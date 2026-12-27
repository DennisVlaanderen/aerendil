import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as flagsApi from '#lib/server/flags.ts';
import * as segmentsApi from '#lib/server/segments.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import type { FlagDefinition, Segment } from '#lib/flags.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

const parent = { isAdmin: false, permissions: ['flags:read'], selectedEnvironmentId: 'env-prod' };
const flag = { environmentId: 'env-prod', key: 'new-checkout' } as FlagDefinition;
const segmentFor = (key: string): Segment => ({
	environmentId: 'env-prod',
	key,
	name: key,
	revision: 1,
	included: [],
	excluded: [],
	rules: []
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('flag detail page load', () => {
	it('loads the flag from the selected environment, with no segments without segments:read', async () => {
		const getSpy = vi.spyOn(flagsApi, 'getFlag').mockResolvedValue(flag);
		const listSpy = vi.spyOn(segmentsApi, 'listSegments');

		const data = await load(makeLoadEvent<Event>({ parent, params: { key: 'new-checkout' } }));

		expect(data).toEqual({ flag, segmentKeys: [] });
		expect(getSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'new-checkout');
		expect(listSpy).not.toHaveBeenCalled();
	});

	it('lists the segment keys for the inSegment picker with segments:read', async () => {
		vi.spyOn(flagsApi, 'getFlag').mockResolvedValue(flag);
		vi.spyOn(segmentsApi, 'listSegments').mockResolvedValue([
			segmentFor('beta'),
			segmentFor('staff')
		]);

		const data = await load(
			makeLoadEvent<Event>({
				parent: { ...parent, permissions: ['flags:read', 'segments:read'] },
				params: { key: 'new-checkout' }
			})
		);

		expect(data).toMatchObject({ segmentKeys: ['beta', 'staff'] });
	});

	it('answers 404 for an unknown flag', async () => {
		vi.spyOn(flagsApi, 'getFlag').mockResolvedValue(null);

		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent, params: { key: 'gone' } }))
		);

		expect(isHttpError(thrown, 404)).toBe(true);
	});

	it('answers 404 without an auth token', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent, params: { key: 'x' }, cookies: fakeCookies() }))
		);

		expect(isHttpError(thrown, 404)).toBe(true);
	});
});
