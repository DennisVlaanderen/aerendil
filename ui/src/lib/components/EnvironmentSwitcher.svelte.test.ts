import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import EnvironmentSwitcher from './EnvironmentSwitcher.svelte';

vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn() }));

const environments = [
	{ id: 'prd', name: 'Production', order: 0, color: '1' },
	{ id: 'stg', name: 'Staging', order: 1, color: '4' },
	{ id: 'dev', name: 'Development', order: 2, color: '' }
];

function dotColor(element: Element | null): string | undefined {
	return (
		element?.querySelector('[data-environment-color]')?.getAttribute('data-environment-color') ??
		undefined
	);
}

describe('EnvironmentSwitcher', () => {
	test("includes the selected environment's name in the button's accessible name", async () => {
		const screen = await render(EnvironmentSwitcher, {
			environments,
			selectedEnvironmentId: 'prd'
		});

		await expect
			.element(screen.getByRole('button', { name: 'Selected environment: Production' }))
			.toBeInTheDocument();
	});

	test("shows the selected environment's colour as a dot in the button", async () => {
		const screen = await render(EnvironmentSwitcher, {
			environments,
			selectedEnvironmentId: 'prd'
		});
		const button = screen.getByRole('button', { name: /Production/ }).element();

		expect(dotColor(button)).toBe('#ef4444');
		const dot = button.querySelector('[data-environment-color]') as HTMLElement;
		expect(getComputedStyle(dot).backgroundColor).toBe('rgb(239, 68, 68)');
		expect(dot.getAttribute('aria-hidden')).toBe('true');
	});

	test('keeps the layers icon for an environment without a colour', async () => {
		const screen = await render(EnvironmentSwitcher, {
			environments,
			selectedEnvironmentId: 'dev'
		});
		const button = screen.getByRole('button', { name: /Development/ }).element();

		expect(dotColor(button)).toBeUndefined();
		expect(button.querySelector('.icon-\\[lucide--layers\\]')).not.toBeNull();
	});

	test('shows each option with its colour', async () => {
		const screen = await render(EnvironmentSwitcher, {
			environments,
			selectedEnvironmentId: 'prd'
		});

		await screen.getByRole('button', { name: /Production/ }).click();

		expect(dotColor(screen.getByRole('option', { name: 'Production' }).element())).toBe('#ef4444');
		expect(dotColor(screen.getByRole('option', { name: 'Staging' }).element())).toBe('#22c55e');
		expect(dotColor(screen.getByRole('option', { name: 'Development' }).element())).toBeUndefined();
	});
});
