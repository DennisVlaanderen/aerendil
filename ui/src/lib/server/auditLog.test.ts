import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '#lib/test/bff.ts';
import { listAuditLog } from './auditLog';

const page = { limit: 25, total: 1, start: 1, end: 1 };
const entry = {
	id: 1,
	timestamp: 1766361600000,
	actorId: 'u-1',
	action: 'update',
	targetType: 'flag',
	success: true,
	statusCode: 200
};

beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn());
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('listAuditLog', () => {
	it('returns the entries and page on success', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { audits: [entry], page }));

		expect(await listAuditLog('a-token')).toEqual({ entries: [entry], page });
		expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/audits$/), {
			headers: { Authorization: 'Bearer a-token' }
		});
	});

	it('sends only the filters that are set', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { audits: [], page }));

		await listAuditLog('a-token', {
			targetType: 'flag',
			targetId: 'new-checkout',
			actorId: 'u-1',
			from: '2026-12-01T00:00:00Z',
			to: '',
			limit: 50,
			cursor: '50'
		});

		const url = new URL(vi.mocked(fetch).mock.calls[0][0] as string);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			targetType: 'flag',
			targetId: 'new-checkout',
			actorId: 'u-1',
			from: '2026-12-01T00:00:00Z',
			limit: '50',
			cursor: '50'
		});
	});

	it('returns an empty page with the requested limit on a backend error', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(403, { error: 'forbidden' }));

		expect(await listAuditLog('a-token', { limit: 10 })).toEqual({
			entries: [],
			page: { limit: 10, total: 0, start: 0, end: 0 }
		});
		expect(console.error).toHaveBeenCalledWith('listAuditLog: backend returned 403');
	});

	it('returns an empty page for a malformed payload', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { audits: 'nope' }));

		expect(await listAuditLog('a-token')).toEqual({
			entries: [],
			page: { limit: 25, total: 0, start: 0, end: 0 }
		});
	});
});
