import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as environmentsApi from '#lib/server/environments.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];
type Environment = Awaited<ReturnType<typeof environmentsApi.listEnvironments>>[number];

const reader = { isAdmin: false, permissions: ['environments:read'] };

afterEach(() => {
	vi.restoreAllMocks();
});

describe('environment settings page load', () => {
	it('answers 403 without environments:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: [] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns every environment', async () => {
		const environments = [{ id: 'env-prod', name: 'Production' }] as unknown as Environment[];
		vi.spyOn(environmentsApi, 'listEnvironments').mockResolvedValue(environments);

		expect(await load(makeLoadEvent<Event>({ parent: reader }))).toEqual({ environments });
	});

	it('returns no environments without an auth token', async () => {
		const data = await load(makeLoadEvent<Event>({ parent: reader, cookies: fakeCookies() }));

		expect(data).toEqual({ environments: [] });
	});
});
