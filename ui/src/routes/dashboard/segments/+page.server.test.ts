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

afterEach(() => {
	vi.restoreAllMocks();
});

describe('segments page load', () => {
	it('answers 403 without segments:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { ...reader, permissions: [] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('lists the segments of the selected environment', async () => {
		const segments = [{ environmentId: 'env-prod', key: 'beta' }] as Segment[];
		const listSpy = vi.spyOn(segmentsApi, 'listSegments').mockResolvedValue(segments);

		expect(await load(makeLoadEvent<Event>({ parent: reader }))).toEqual({ segments });
		expect(listSpy).toHaveBeenCalledWith('tok-123', 'env-prod');
	});

	it('returns no segments without a selected environment', async () => {
		const data = await load(
			makeLoadEvent<Event>({ parent: { ...reader, selectedEnvironmentId: undefined } })
		);

		expect(data).toEqual({ segments: [] });
	});
});
