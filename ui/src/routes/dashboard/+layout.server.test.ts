import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import * as auth from '#lib/server/auth.ts';
import * as flagsApi from '#lib/server/flags.ts';
import { fakeCookies, makeLoadEvent, makeSession, thrownBy } from '#lib/test/bff.ts';
import { load } from './+layout.server';

type Event = Parameters<typeof load>[0];

const environments = [
	{ id: 'env-dev', name: 'Development', order: 0, color: '#22c55e' },
	{ id: 'env-prod', name: 'Production', order: 1, color: '#ef4444' }
];

afterEach(() => {
	vi.restoreAllMocks();
});

describe('dashboard layout load', () => {
	it('redirects to /login without a session', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(null);

		const thrown = await thrownBy(() => load(makeLoadEvent<Event>()));

		expect(isRedirect(thrown)).toBe(true);
		expect(thrown).toMatchObject({ status: 303, location: '/login' });
	});

	it('keeps the selected environment from the cookie and loads its flags', async () => {
		const session = makeSession({ environments });
		vi.spyOn(auth, 'getSession').mockResolvedValue(session);
		const listSpy = vi.spyOn(flagsApi, 'listFlags').mockResolvedValue([]);
		const cookies = fakeCookies({
			'aerendil.auth': 'tok-123',
			'aerendil.selected-environment': 'env-prod'
		});

		const data = await load(makeLoadEvent<Event>({ cookies }));

		expect(data).toEqual({ ...session, flags: [], selectedEnvironmentId: 'env-prod' });
		expect(listSpy).toHaveBeenCalledWith('tok-123', 'env-prod');
	});

	it('falls back to the first environment when the cookie names an inaccessible one', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ environments }));
		vi.spyOn(flagsApi, 'listFlags').mockResolvedValue([]);
		const cookies = fakeCookies({
			'aerendil.auth': 'tok-123',
			'aerendil.selected-environment': 'env-gone'
		});

		const data = await load(makeLoadEvent<Event>({ cookies }));

		expect(data).toMatchObject({ selectedEnvironmentId: 'env-dev' });
	});

	it('loads no flags when the session has no environments', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ environments: [] }));
		const listSpy = vi.spyOn(flagsApi, 'listFlags');

		const data = await load(makeLoadEvent<Event>());

		expect(data).toMatchObject({ flags: [], selectedEnvironmentId: undefined });
		expect(listSpy).not.toHaveBeenCalled();
	});
});
