import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

const goto = vi.hoisted(() => vi.fn());

vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({
	page: { status: 404, error: { message: 'Not Found' } }
}));

import ErrorPage from './+error.svelte';

describe('root error page', () => {
	beforeEach(() => {
		goto.mockClear();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('stays put instead of redirecting after a countdown', async () => {
		vi.useFakeTimers();
		const screen = await render(ErrorPage);

		vi.advanceTimersByTime(60_000);

		expect(goto).not.toHaveBeenCalled();
		expect(screen.container.textContent).not.toMatch(/Redirecting/);
		expect(screen.container.querySelector('[aria-live]')).toBeNull();
	});

	test('still goes to the login page from the button', async () => {
		const screen = await render(ErrorPage);

		await screen.getByRole('button', { name: 'Go to login' }).click();

		expect(goto).toHaveBeenCalledWith('/login');
	});
});
