import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { ErrorCode, resolveErrorMessage } from '#lib/errors.ts';
import { toast } from '#lib/toast.svelte.ts';
import EnvironmentSwitcher from './EnvironmentSwitcher.svelte';

const mocks = vi.hoisted(() => ({ invalidateAll: vi.fn(), apiRequest: vi.fn() }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock('#lib/client/api.ts', () => ({ apiRequest: mocks.apiRequest }));

beforeEach(() => {
	vi.clearAllMocks();
	toast.dismiss();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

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

describe('EnvironmentSwitcher selection', () => {
	const props = { environments, selectedEnvironmentId: 'prd' };

	test('renders nothing without environments', async () => {
		const screen = await render(EnvironmentSwitcher, {
			environments: [],
			selectedEnvironmentId: undefined
		});

		expect(screen.container.querySelector('button')).toBeNull();
	});

	test('stores the chosen environment and reloads the data', async () => {
		const screen = await render(EnvironmentSwitcher, props);

		await screen.getByRole('button', { name: 'Selected environment: Production' }).click();
		await screen.getByRole('option', { name: 'Staging' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/selected-environment', {
			method: 'POST',
			body: JSON.stringify({ environmentId: 'stg' })
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
	});

	test('does nothing when the selected environment is chosen again', async () => {
		const screen = await render(EnvironmentSwitcher, props);

		await screen.getByRole('button', { name: 'Selected environment: Production' }).click();
		await screen.getByRole('option', { name: 'Production' }).click();

		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows a refused switch as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'nope', code: ErrorCode.AuthForbidden });
		const screen = await render(EnvironmentSwitcher, props);

		await screen.getByRole('button', { name: 'Selected environment: Production' }).click();
		await screen.getByRole('option', { name: 'Staging' }).click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.AuthForbidden))
		);
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('closes on Escape and on a click outside', async () => {
		const screen = await render(EnvironmentSwitcher, props);
		const trigger = screen.getByRole('button', { name: 'Selected environment: Production' });

		await trigger.click();
		await userEvent.keyboard('{Escape}');
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();

		await trigger.click();
		document.body.click();
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
	});
});
