import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as clusterApi from '#lib/server/cluster.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];
type Status = NonNullable<Awaited<ReturnType<typeof clusterApi.getClusterStatus>>>;

afterEach(() => {
	vi.restoreAllMocks();
});

describe('cluster page load', () => {
	it('answers 403 for anyone but an admin', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: ['flags:read'] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('returns the cluster status for an admin', async () => {
		const status = { leaderId: 'node-1' } as Status;
		const getSpy = vi.spyOn(clusterApi, 'getClusterStatus').mockResolvedValue(status);

		expect(await load(makeLoadEvent<Event>({ parent: { isAdmin: true } }))).toEqual({ status });
		expect(getSpy).toHaveBeenCalledWith('tok-123');
	});

	it('returns a null status without an auth token', async () => {
		const data = await load(
			makeLoadEvent<Event>({ parent: { isAdmin: true }, cookies: fakeCookies() })
		);

		expect(data).toEqual({ status: null });
	});
});
