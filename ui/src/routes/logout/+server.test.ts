import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { fakeCookies, makeRequestEvent, thrownBy } from '#lib/test/bff.ts';
import { POST } from './+server';

type LogoutEvent = Parameters<typeof POST>[0];

describe('POST /logout', () => {
	it('clears the auth cookie and redirects to /login', async () => {
		const cookies = fakeCookies({ 'aerendil.auth': 'tok-123' });

		const thrown = await thrownBy(() => POST(makeRequestEvent<LogoutEvent>({ cookies })));

		expect(isRedirect(thrown)).toBe(true);
		expect(thrown).toMatchObject({ status: 303, location: '/login' });
		expect(cookies.delete).toHaveBeenCalledWith('aerendil.auth', { path: '/' });
	});
});
