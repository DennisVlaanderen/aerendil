import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as segmentsApi from '#lib/server/segments.ts';
import { makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import type { Segment } from '#lib/flags.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

const reader = {
	isAdmin: false,
	permissions: ['segments:read'],
	selectedEnvironmentId: 'env-prod'
};
const segment = { environmentId: 'env-prod', key: 'beta' } as Segment;

afterEach(() => {
	vi.restoreAllMocks();
});

describe('segment detail page load', () => {
	it('answers 403 without segments:read', async () => {
		const thrown = await thrownBy(() =>
			load(
				makeLoadEvent<Event>({ parent: { ...reader, permissions: [] }, params: { key: 'beta' } })
			)
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('loads the segment from the selected environment', async () => {
		const getSpy = vi.spyOn(segmentsApi, 'getSegment').mockResolvedValue(segment);

		const data = await load(makeLoadEvent<Event>({ parent: reader, params: { key: 'beta' } }));

		expect(data).toEqual({ segment });
		expect(getSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'beta');
	});

	it('answers 404 for an unknown segment', async () => {
		vi.spyOn(segmentsApi, 'getSegment').mockResolvedValue(null);

		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: reader, params: { key: 'gone' } }))
		);

		expect(isHttpError(thrown, 404)).toBe(true);
	});

	it('answers 404 without a selected environment', async () => {
		const getSpy = vi.spyOn(segmentsApi, 'getSegment');

		const thrown = await thrownBy(() =>
			load(
				makeLoadEvent<Event>({
					parent: { ...reader, selectedEnvironmentId: undefined },
					params: { key: 'beta' }
				})
			)
		);

		expect(isHttpError(thrown, 404)).toBe(true);
		expect(getSpy).not.toHaveBeenCalled();
	});
});
