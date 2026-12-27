import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import { clearAuthCookie, getSession, login, setAuthCookie } from './auth';
import { ErrorCode } from '#lib/errors.ts';

// login()/getSession() call the backend over AERENDIL_API_ORIGIN (default
// http://127.0.0.1:8080), which only exists in a real deployment. This suite
// runs in a plain Node environment, so fetch is mocked -- these are unit
// tests for the response-handling logic, not integration tests against a
// live backend.
function jsonResponse(status: number, body: unknown): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		json: async () => body
	} as Response;
}

function fakeCookies(store: Record<string, string> = {}): Cookies {
	return {
		get: (name: string) => store[name],
		getAll: () => Object.entries(store).map(([name, value]) => ({ name, value })),
		set: vi.fn(),
		delete: vi.fn(),
		serialize: vi.fn()
	} as unknown as Cookies;
}

describe('login', () => {
	beforeEach(() => {
		vi.stubGlobal('fetch', vi.fn());
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('returns the token for valid credentials', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(
			jsonResponse(200, { token: 'abc', user: { id: 'u1', username: 'admin' } })
		);

		const result = await login('admin', 'admin123');

		expect(result).toEqual({ token: 'abc' });
	});

	it('returns the backend error and code for rejected credentials', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(
			jsonResponse(401, {
				error: 'invalid username or password',
				code: ErrorCode.AuthInvalidCredentials
			})
		);

		const result = await login('guest', 'wrong');

		expect(result).toEqual({
			error: 'invalid username or password',
			code: ErrorCode.AuthInvalidCredentials,
			status: 401
		});
	});

	it('falls back to a generic error when the backend response is missing a token', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(
			jsonResponse(200, { user: { id: 'u1', username: 'admin' } })
		);

		const result = await login('admin', 'admin123');

		expect(result).toEqual({
			error: 'Invalid username or password.',
			code: 'internal',
			status: 200
		});
	});

	it('returns null when the backend cannot be reached', async () => {
		vi.mocked(fetch).mockRejectedValueOnce(new TypeError('fetch failed'));

		expect(await login('admin', 'admin123')).toBeNull();
	});
});

describe('getSession', () => {
	beforeEach(() => {
		vi.stubGlobal('fetch', vi.fn());
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('returns null when there is no auth cookie', async () => {
		const result = await getSession(fakeCookies());

		expect(result).toBeNull();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('returns the session when the backend confirms the token', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(
			jsonResponse(200, {
				user: { id: 'u2', username: 'someone' },
				isAdmin: false,
				permissions: ['flags:read'],
				environments: [{ id: 'env1', name: 'Production', order: 0 }]
			})
		);

		const result = await getSession(fakeCookies({ 'aerendil.auth': 'a-token' }));

		expect(result).toEqual({
			id: 'u2',
			username: 'someone',
			isAdmin: false,
			permissions: ['flags:read'],
			environments: [{ id: 'env1', name: 'Production', order: 0 }],
			environmentIds: ['env1']
		});
		expect(fetch).toHaveBeenCalledWith(
			expect.stringContaining('/api/auth/me'),
			expect.objectContaining({ headers: { Authorization: 'Bearer a-token' } })
		);
	});

	it('returns null when the backend rejects the token', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(401, { error: 'invalid token' }));

		const result = await getSession(fakeCookies({ 'aerendil.auth': 'stale-token' }));

		expect(result).toBeNull();
	});

	it('returns null when isAdmin or permissions are missing from the response', async () => {
		vi.mocked(fetch).mockResolvedValueOnce(
			jsonResponse(200, { user: { id: 'u2', username: 'someone' } })
		);

		const result = await getSession(fakeCookies({ 'aerendil.auth': 'a-token' }));

		expect(result).toBeNull();
	});
});

describe('auth cookie', () => {
	it('sets the token as an httpOnly cookie for a day', () => {
		const cookies = fakeCookies();

		setAuthCookie(cookies, 'tok-1');

		expect(cookies.set).toHaveBeenCalledWith(
			'aerendil.auth',
			'tok-1',
			expect.objectContaining({ path: '/', httpOnly: true, sameSite: 'lax', maxAge: 86400 })
		);
	});

	it('clears the token cookie', () => {
		const cookies = fakeCookies();

		clearAuthCookie(cookies);

		expect(cookies.delete).toHaveBeenCalledWith('aerendil.auth', { path: '/' });
	});
});
