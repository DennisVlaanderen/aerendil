import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as groupsApi from '#lib/server/groups.ts';
import * as environmentsApi from '#lib/server/environments.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];
type Group = Awaited<ReturnType<typeof groupsApi.listGroups>>[number];
type Environment = Awaited<ReturnType<typeof environmentsApi.listEnvironments>>[number];

const reader = { isAdmin: false, permissions: ['groups:read'] };

afterEach(() => {
	vi.restoreAllMocks();
});

describe('groups page load', () => {
	it('answers 403 without groups:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: [] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns the groups, the permission catalog and every environment', async () => {
		const groups = [{ id: 'g-1', name: 'Editors' }] as unknown as Group[];
		const environments = [{ id: 'env-prod', name: 'Production' }] as unknown as Environment[];
		vi.spyOn(groupsApi, 'listGroups').mockResolvedValue(groups);
		const envSpy = vi.spyOn(environmentsApi, 'listEnvironments').mockResolvedValue(environments);

		const data = await load(makeLoadEvent<Event>({ parent: reader }));

		expect(data).toEqual({ groups, allPermissions: groupsApi.ALL_PERMISSIONS, environments });
		expect(envSpy).toHaveBeenCalledWith('tok-123');
	});

	it('returns empty lists without an auth token', async () => {
		const data = await load(makeLoadEvent<Event>({ parent: reader, cookies: fakeCookies() }));

		expect(data).toMatchObject({ groups: [], environments: [] });
	});
});
