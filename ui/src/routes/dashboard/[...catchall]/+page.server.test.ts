import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

describe('dashboard catch-all load', () => {
	it('sets the route-not-found flash and redirects to the dashboard', async () => {
		const cookies = fakeCookies();

		const thrown = await thrownBy(() => load(makeLoadEvent<Event>({ cookies })));

		expect(isRedirect(thrown)).toBe(true);
		expect(thrown).toMatchObject({ status: 307, location: '/dashboard' });
		expect(cookies.set).toHaveBeenCalledWith(
			'aerendil.flash',
			'route-not-found',
			expect.objectContaining({ maxAge: 60 })
		);
	});
});
