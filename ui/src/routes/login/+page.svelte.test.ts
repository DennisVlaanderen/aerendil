import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import LoginPage from './+page.svelte';

// Production builds are covered by +page.production.svelte.test.ts: a mocked
// `$app/env` export is fixed once the page has imported it.
vi.mock('$app/env', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env')>()),
	dev: true
}));

const mocks = vi.hoisted(() => ({
	goto: vi.fn(),
	apiRequest: vi.fn()
}));

vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('#lib/client/api.ts', () => ({ apiRequest: mocks.apiRequest }));

beforeEach(() => {
	mocks.goto.mockReset();
	mocks.apiRequest.mockReset();
});

test('shows the demo credentials in development', async () => {
	const screen = await render(LoginPage);

	await expect.element(screen.getByText('Demo credentials:')).toBeInTheDocument();
	await expect.element(screen.getByText('Admin: admin / admin123')).toBeInTheDocument();
});

describe('login form', () => {
	async function submit(username: string, password: string) {
		const screen = await render(LoginPage);
		await userEvent.fill(screen.getByLabelText('Username'), username);
		await userEvent.fill(screen.getByLabelText('Password'), password);
		await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
		return screen;
	}

	test('posts the credentials and navigates to the dashboard on success', async () => {
		mocks.apiRequest.mockResolvedValueOnce({ data: {} });

		await submit('admin', 'secret');

		await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledOnce());
		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/login', {
			method: 'POST',
			body: JSON.stringify({ username: 'admin', password: 'secret' })
		});
		expect(mocks.goto.mock.calls[0][0]).toMatch(/\/dashboard$/);
	});

	test('shows the error message and stays on the page on failure', async () => {
		mocks.apiRequest.mockResolvedValueOnce({ error: 'invalid', code: 'A01-0001' });

		const screen = await submit('admin', 'wrong');

		await expect.element(screen.getByText('Invalid username or password.')).toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
