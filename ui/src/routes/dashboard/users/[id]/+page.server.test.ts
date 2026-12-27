import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as usersApi from '#lib/server/users.ts';
import * as groupsApi from '#lib/server/groups.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];
type User = Awaited<ReturnType<typeof usersApi.listUsers>>[number];
type Group = Awaited<ReturnType<typeof groupsApi.listGroups>>[number];

const reader = { isAdmin: false, permissions: ['users:read'] };
const alice = { id: 'u-1', username: 'alice', active: true, groupIds: [] } as unknown as User;
const editors = { id: 'g-1', name: 'Editors', permissions: [] } as unknown as Group;

afterEach(() => {
	vi.restoreAllMocks();
});

describe('user detail page load', () => {
	it('answers 403 without users:read', async () => {
		const thrown = await thrownBy(() =>
			load(
				makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: [] }, params: { id: 'u-1' } })
			)
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns the user and every group', async () => {
		vi.spyOn(usersApi, 'listUsers').mockResolvedValue([alice]);
		vi.spyOn(groupsApi, 'listGroups').mockResolvedValue([editors]);

		const data = await load(makeLoadEvent<Event>({ parent: reader, params: { id: 'u-1' } }));

		expect(data).toEqual({ user: alice, groups: [editors] });
	});

	it('answers 404 for an unknown user', async () => {
		vi.spyOn(usersApi, 'listUsers').mockResolvedValue([alice]);
		vi.spyOn(groupsApi, 'listGroups').mockResolvedValue([]);

		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: reader, params: { id: 'u-404' } }))
		);

		expect(isHttpError(thrown, 404)).toBe(true);
	});

	it('answers 404 without an auth token', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: reader, params: { id: 'u-1' }, cookies: fakeCookies() }))
		);

		expect(isHttpError(thrown, 404)).toBe(true);
	});
});
