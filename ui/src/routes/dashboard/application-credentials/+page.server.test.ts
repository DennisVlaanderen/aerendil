import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as credentialsApi from '#lib/server/applicationCredentials.ts';
import { makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];
type Credential = Awaited<ReturnType<typeof credentialsApi.listApplicationCredentials>>[number];

const reader = {
	isAdmin: false,
	permissions: ['applicationCredentials:read'],
	selectedEnvironmentId: 'env-prod'
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('application credentials page load', () => {
	it('answers 403 without applicationCredentials:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { ...reader, permissions: [] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('lists the credentials of the selected environment', async () => {
		const applicationCredentials = [{ id: 'c-1', name: 'billing' }] as unknown as Credential[];
		const listSpy = vi
			.spyOn(credentialsApi, 'listApplicationCredentials')
			.mockResolvedValue(applicationCredentials);

		const data = await load(makeLoadEvent<Event>({ parent: reader }));

		expect(data).toEqual({ applicationCredentials, selectedEnvironmentId: 'env-prod' });
		expect(listSpy).toHaveBeenCalledWith('tok-123', 'env-prod');
	});

	it('returns no credentials without a selected environment', async () => {
		const data = await load(
			makeLoadEvent<Event>({ parent: { ...reader, selectedEnvironmentId: undefined } })
		);

		expect(data).toEqual({ applicationCredentials: [], selectedEnvironmentId: undefined });
	});
});
