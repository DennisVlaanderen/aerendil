import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

describe('new segment page load', () => {
	it('answers 403 without segments:write', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: ['segments:read'] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('lets an admin through', async () => {
		await expect(
			load(makeLoadEvent<Event>({ parent: { isAdmin: true, permissions: [] } }))
		).resolves.toBeUndefined();
	});
});
