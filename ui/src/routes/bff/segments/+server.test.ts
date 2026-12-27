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
import { POST } from './+server';

type CreateSegmentEvent = Parameters<typeof POST>[0];

const segment = {
	environmentId: 'env-prod',
	key: 'beta',
	name: 'Beta',
	revision: 1,
	included: ['u-1'],
	excluded: [],
	rules: []
};

const call = (overrides: FakeRequestEventOptions = {}) =>
	POST(makeRequestEvent<CreateSegmentEvent>({ request: jsonRequest(segment), ...overrides }));

afterEach(() => {
	vi.restoreAllMocks();
});

describe('POST /bff/segments', () => {
	it('requires a session with segments:write', async () => {
		vi.spyOn(auth, 'getSession')
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce(makeSession({ permissions: ['segments:read'] }));
		const createSpy = vi.spyOn(segmentsApi, 'createSegment');

		for (let i = 0; i < 2; i++) {
			const response = await call();
			expect(response.status).toBe(403);
			expect((await response.json()).code).toBe(ErrorCode.AuthForbidden);
		}
		expect(createSpy).not.toHaveBeenCalled();
	});

	it('rejects a body that is not a JSON object', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:write'] })
		);

		for (const request of [invalidJsonRequest(), jsonRequest(null)]) {
			const response = await call({ request });
			expect(response.status).toBe(400);
			expect((await response.json()).code).toBe(ErrorCode.BadRequestBody);
		}
	});

	it('requires an environmentId in the body', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:write'] })
		);

		const response = await call({ request: jsonRequest({ key: 'beta' }) });

		expect(response.status).toBe(400);
		expect((await response.json()).code).toBe(ErrorCode.BadRequestSegmentEnvironmentIDRequired);
	});

	it('creates the segment with the session token and returns 201', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:write'] })
		);
		const createSpy = vi.spyOn(segmentsApi, 'createSegment').mockResolvedValue({ segment });

		const response = await call();

		expect(response.status).toBe(201);
		expect(await response.json()).toEqual(segment);
		expect(createSpy).toHaveBeenCalledWith('tok-123', segment);
	});

	it('passes a backend failure through', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:write'] })
		);
		vi.spyOn(segmentsApi, 'createSegment').mockResolvedValue({
			error: 'segment already exists',
			code: ErrorCode.ConflictSegmentExists,
			status: 409
		});

		const response = await call();

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: 'segment already exists',
			code: ErrorCode.ConflictSegmentExists
		});
	});

	it('answers 401 when the auth cookie is gone', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(
			makeSession({ permissions: ['segments:write'] })
		);
		const createSpy = vi.spyOn(segmentsApi, 'createSegment');

		const response = await call({ cookies: fakeCookies() });

		expect(response.status).toBe(401);
		expect((await response.json()).code).toBe(ErrorCode.AuthInvalidToken);
		expect(createSpy).not.toHaveBeenCalled();
	});
});
