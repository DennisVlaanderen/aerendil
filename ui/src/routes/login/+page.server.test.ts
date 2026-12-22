import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import * as auth from '#lib/server/auth.ts';
import { makeLoadEvent, makeSession, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

afterEach(() => {
	vi.restoreAllMocks();
});

describe('login page load', () => {
	it('sends a signed-in user to the dashboard', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession());

		const thrown = await thrownBy(() => load(makeLoadEvent<Event>()));

		expect(isRedirect(thrown)).toBe(true);
		expect(thrown).toMatchObject({ status: 303, location: '/dashboard' });
	});

	it('shows the form to anyone else', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(null);

		await expect(load(makeLoadEvent<Event>())).resolves.toBeUndefined();
	});
});
