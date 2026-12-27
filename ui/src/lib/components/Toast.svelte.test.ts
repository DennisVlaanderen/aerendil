import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from '#lib/toast.svelte.ts';
import Toast from './Toast.svelte';

afterEach(() => {
	toast.dismiss();
	vi.useRealTimers();
});

describe('Toast', () => {
	test('shows nothing without a message', async () => {
		const screen = await render(Toast);

		await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
	});

	test('announces the message politely and can be dismissed', async () => {
		const screen = await render(Toast);

		toast.show('Saved.');

		await expect.element(screen.getByRole('status')).toHaveTextContent('Saved.');
		await expect.element(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
		await screen.getByRole('button', { name: 'Dismiss' }).click();
		await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
	});
});

describe('toast store', () => {
	test('hides the message after the duration', () => {
		vi.useFakeTimers();

		toast.show('Saved.', 1000);
		vi.advanceTimersByTime(999);
		expect(toast.message).toBe('Saved.');
		vi.advanceTimersByTime(1);
		expect(toast.message).toBeNull();
	});

	test('a newer message restarts the timer', () => {
		vi.useFakeTimers();

		toast.show('First.', 1000);
		vi.advanceTimersByTime(800);
		toast.show('Second.', 1000);
		vi.advanceTimersByTime(800);

		expect(toast.message).toBe('Second.');
		vi.advanceTimersByTime(200);
		expect(toast.message).toBeNull();
	});

	test('defaults to five seconds', () => {
		vi.useFakeTimers();

		toast.show('Saved.');
		vi.advanceTimersByTime(4999);
		expect(toast.message).toBe('Saved.');
		vi.advanceTimersByTime(1);
		expect(toast.message).toBeNull();
	});
});
