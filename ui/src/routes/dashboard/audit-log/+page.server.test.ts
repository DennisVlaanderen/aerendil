import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import * as auditLog from '#lib/server/auditLog.ts';
import { fakeCookies, makeLoadEvent, thrownBy } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

const reader = { isAdmin: false, permissions: ['audits:read'] };
const result = { entries: [], page: { limit: 25, total: 0, start: 0, end: 0 } };

afterEach(() => {
	vi.restoreAllMocks();
});

describe('audit log page load', () => {
	it('answers 403 without audits:read', async () => {
		const thrown = await thrownBy(() =>
			load(makeLoadEvent<Event>({ parent: { isAdmin: false, permissions: ['flags:read'] } }))
		);

		expect(isHttpError(thrown, 403)).toBe(true);
	});

	it('passes the URL filters through and returns the page sizes', async () => {
		const listSpy = vi.spyOn(auditLog, 'listAuditLog').mockResolvedValue(result);

		const data = await load(
			makeLoadEvent<Event>({
				parent: reader,
				url: 'http://localhost/dashboard/audit-log?targetType=flag&targetId=x&actorId=u-1&from=a&to=b&limit=50&cursor=50'
			})
		);

		const filter = {
			targetType: 'flag',
			targetId: 'x',
			actorId: 'u-1',
			from: 'a',
			to: 'b',
			limit: 50,
			cursor: '50'
		};
		expect(listSpy).toHaveBeenCalledWith('tok-123', filter);
		expect(data).toEqual({ ...result, filter, pageSizes: [10, 25, 50, 100] });
	});

	it('uses the default page size for a limit it does not offer', async () => {
		const listSpy = vi.spyOn(auditLog, 'listAuditLog').mockResolvedValue(result);

		await load(
			makeLoadEvent<Event>({ parent: reader, url: 'http://localhost/dashboard/audit-log?limit=7' })
		);

		expect(listSpy.mock.calls[0][1]).toMatchObject({ limit: 25, targetType: '', cursor: '' });
	});

	it('returns an empty page without an auth token', async () => {
		const listSpy = vi.spyOn(auditLog, 'listAuditLog');

		const data = await load(makeLoadEvent<Event>({ parent: reader, cookies: fakeCookies() }));

		expect(listSpy).not.toHaveBeenCalled();
		expect(data).toMatchObject(result);
	});
});
