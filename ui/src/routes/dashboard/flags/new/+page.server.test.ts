import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

describe('new flag page load', () => {
	it('answers 403 without flags:write', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: ['flags:read'] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns the session environments to create the flag in', async () => {
		const environments = [{ id: 'env-prod', name: 'Production' }];

		const data = await load(
			makeLoadEvent<Event>({
				parent: { isAdmin: false, permissions: ['flags:write'], environments }
			})
		);

		expect(data).toEqual({ environments });
	});
});
