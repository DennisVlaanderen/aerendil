import { afterEach, describe, expect, it, vi } from 'vitest';
import * as auth from '#lib/server/auth.ts';
import * as segmentsApi from '#lib/server/segments.ts';
import { ErrorCode } from '#lib/errors.ts';
import {
	fakeCookies,
	invalidJsonRequest,
	jsonRequest,
	makeRequestEvent,
	makeSession,
	type FakeRequestEventOptions
} from '#lib/test/bff.ts';
import { DELETE, PUT } from './+server';

type PutSegmentEvent = Parameters<typeof PUT>[0];
type DeleteSegmentEvent = Parameters<typeof DELETE>[0];

const url = 'http://localhost/bff/segments/beta?environmentId=env-prod';
const segment = {
	environmentId: 'env-prod',
	key: 'beta',
	name: 'Beta',
	revision: 1,
	included: ['u-1'],
	excluded: [],
	rules: []
};

const put = (overrides: FakeRequestEventOptions = {}) =>
	PUT(
		makeRequestEvent<PutSegmentEvent>({
			params: { key: 'beta' },
			url,
			request: jsonRequest(segment, 'PUT', url),
			...overrides
		})
	);

const del = (overrides: FakeRequestEventOptions = {}) =>
	DELETE(
		makeRequestEvent<DeleteSegmentEvent>({
			params: { key: 'beta' },
			url,
			request: new Request(url, { method: 'DELETE' }),
			...overrides
		})
	);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('PUT /bff/segments/[key]', () => {
	it('requires a session with segments:update', async () => {
		vi.spyOn(auth, 'getSession')
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce(makeSession({ permissions: ['segments:write'] }));

		for (let i = 0; i < 2; i++) {
			const response = await put();
			expect(response.status).toBe(403);
			expect((await response.json()).code).toBe(ErrorCode.AuthForbidden);
		}
	});

	it('requires the environmentId query parameter', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:update'] })
		);

		const response = await put({ url: 'http://localhost/bff/segments/beta' });

		expect(response.status).toBe(400);
		expect((await response.json()).code).toBe(ErrorCode.BadRequestSegmentEnvironmentIDRequired);
	});

	it('rejects a body that is not JSON', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:update'] })
		);

		const response = await put({ request: invalidJsonRequest('PUT', url) });

		expect(response.status).toBe(400);
		expect((await response.json()).code).toBe(ErrorCode.BadRequestBody);
	});

	it('forwards the environment, key and body and returns the saved segment', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:update'] })
		);
		const updateSpy = vi.spyOn(segmentsApi, 'updateSegment').mockResolvedValue({ segment });

		const response = await put();

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual(segment);
		expect(updateSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'beta', segment);
	});

	it('passes a backend failure through', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:update'] })
		);
		vi.spyOn(segmentsApi, 'updateSegment').mockResolvedValue({
			error: 'segment not found',
			code: ErrorCode.NotFoundSegment,
			status: 404
		});

		const response = await put();

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			error: 'segment not found',
			code: ErrorCode.NotFoundSegment
		});
	});

	it('answers 401 when the auth cookie is gone', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:update'] })
		);

		const response = await put({ cookies: fakeCookies() });

		expect(response.status).toBe(401);
	});
});

describe('DELETE /bff/segments/[key]', () => {
	it('requires a session with segments:delete', async () => {
		vi.spyOn(auth, 'getSession')
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce(makeSession({ permissions: ['segments:update'] }));

		for (let i = 0; i < 2; i++) {
			expect((await del()).status).toBe(403);
		}
	});

	it('requires the environmentId query parameter', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:delete'] })
		);

		const response = await del({ url: 'http://localhost/bff/segments/beta' });

		expect(response.status).toBe(400);
		expect((await response.json()).code).toBe(ErrorCode.BadRequestSegmentEnvironmentIDRequired);
	});

	it('deletes the segment in the given environment', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:delete'] })
		);
		const deleteSpy = vi.spyOn(segmentsApi, 'deleteSegment').mockResolvedValue(null);

		const response = await del();

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: 'deleted' });
		expect(deleteSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'beta');
	});

	it('passes a refused delete through', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:delete'] })
		);
		vi.spyOn(segmentsApi, 'deleteSegment').mockResolvedValue({
			error: 'segment is in use',
			code: ErrorCode.ConflictSegmentInUse,
			status: 409
		});

		const response = await del();

		expect(response.status).toBe(409);
		expect((await response.json()).code).toBe(ErrorCode.ConflictSegmentInUse);
	});

	it('answers 401 when the auth cookie is gone', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:delete'] })
		);

		expect((await del({ cookies: fakeCookies() })).status).toBe(401);
	});
});
