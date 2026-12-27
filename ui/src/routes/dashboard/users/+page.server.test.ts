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

afterEach(() => {
	vi.restoreAllMocks();
});

describe('users page load', () => {
	it('answers 403 without users:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: [] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns the users and groups', async () => {
		const users = [{ id: 'u-1', username: 'alice' }] as unknown as User[];
		const groups = [{ id: 'g-1', name: 'Editors' }] as unknown as Group[];
		vi.spyOn(usersApi, 'listUsers').mockResolvedValue(users);
		vi.spyOn(groupsApi, 'listGroups').mockResolvedValue(groups);

		expect(await load(makeLoadEvent<Event>({ parent: reader }))).toEqual({ users, groups });
	});

	it('returns empty lists without an auth token', async () => {
		const data = await load(makeLoadEvent<Event>({ parent: reader, cookies: fakeCookies() }));

		expect(data).toEqual({ users: [], groups: [] });
	});
});
