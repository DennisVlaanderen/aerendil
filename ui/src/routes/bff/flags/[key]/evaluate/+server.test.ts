import { afterEach, describe, expect, it, vi } from 'vitest';
import * as auth from '#lib/server/auth.ts';
import * as flagsApi from '#lib/server/flags.ts';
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

type EvaluateEvent = Parameters<typeof POST>[0];

const url = 'http://localhost/bff/flags/new-checkout/evaluate?environmentId=env-prod';
const context = { targetingKey: 'user-1', attributes: { country: 'NL' } };
const result = { value: true, variation: 'true', reason: 'FALLTHROUGH' };

const call = (overrides: FakeRequestEventOptions = {}) =>
	POST(
		makeRequestEvent<EvaluateEvent>({
			params: { key: 'new-checkout' },
			url,
			request: jsonRequest(context, 'POST', url),
			...overrides
		})
	);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('POST /bff/flags/[key]/evaluate', () => {
	it('requires a session with flags:read', async () => {
		vi.spyOn(auth, 'getSession')
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce(makeSession({ permissions: ['segments:read'] }));

		for (let i = 0; i < 2; i++) {
			const response = await call();
			expect(response.status).toBe(403);
			expect((await response.json()).code).toBe(ErrorCode.AuthForbidden);
		}
	});

	it('requires the environmentId query parameter', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ permissions: ['flags:read'] }));

		const response = await call({ url: 'http://localhost/bff/flags/new-checkout/evaluate' });

		expect(response.status).toBe(400);
		expect((await response.json()).code).toBe(ErrorCode.BadRequestFlagsEnvironmentIDRequired);
	});

	it('forwards the context and returns the evaluation result', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ permissions: ['flags:read'] }));
		const evaluateSpy = vi.spyOn(flagsApi, 'evaluateFlag').mockResolvedValue({ result });

		const response = await call();

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual(result);
		expect(evaluateSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'new-checkout', context);
	});

	it('sends a null context for a body that is not JSON, leaving validation to the backend', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ permissions: ['flags:read'] }));
		const evaluateSpy = vi.spyOn(flagsApi, 'evaluateFlag').mockResolvedValue({
			error: 'invalid context',
			code: ErrorCode.BadRequestBody,
			status: 400
		});

		const response = await call({ request: invalidJsonRequest('POST', url) });

		expect(evaluateSpy).toHaveBeenCalledWith('tok-123', 'env-prod', 'new-checkout', null);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: 'invalid context',
			code: ErrorCode.BadRequestBody
		});
	});

	it('answers 401 when the auth cookie is gone', async () => {
		vi.spyOn(auth, 'getSession').mockResolvedValue(makeSession({ permissions: ['flags:read'] }));
		const evaluateSpy = vi.spyOn(flagsApi, 'evaluateFlag');

		const response = await call({ cookies: fakeCookies() });

		expect(response.status).toBe(401);
		expect(evaluateSpy).not.toHaveBeenCalled();
	});
});
