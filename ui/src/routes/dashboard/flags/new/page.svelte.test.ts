import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import { ErrorCode, resolveErrorMessage } from '#lib/errors.ts';
import Page from './+page.svelte';

const mocks = vi.hoisted(() => ({ goto: vi.fn(), invalidateAll: vi.fn(), apiRequest: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, invalidateAll: mocks.invalidateAll }));
vi.mock('#lib/client/api.ts', () => ({ apiRequest: mocks.apiRequest }));

type Props = ComponentProps<typeof Page>;

const environments = [
	{ id: 'env-dev', name: 'Development' },
	{ id: 'env-prod', name: 'Production' }
];

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		data: { environments, selectedEnvironmentId: 'env-prod', ...data },
		params: {}
	} as unknown as Props);
}

function sentBody() {
	return JSON.parse(mocks.apiRequest.mock.calls[0][1].body);
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('new flag page', () => {
	test('says so when there is no environment to create a flag in', async () => {
		const screen = await renderPage({ environments: [] });

		await expect
			.element(screen.getByText("You don't have write access to any environment yet."))
			.toBeInTheDocument();
		await expect
			.element(screen.getByRole('button', { name: 'Create flag' }))
			.not.toBeInTheDocument();
	});

	test('creates a boolean flag serving false, then opens it in the selected environment', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'new-checkout');
		await screen.getByRole('checkbox', { name: 'Enabled' }).click();
		await screen.getByRole('checkbox', { name: 'Production' }).click();
		await screen.getByRole('button', { name: 'Create flag' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith(
			'/bff/flags',
			expect.objectContaining({ method: 'POST' })
		);
		expect(sentBody()).toEqual({
			definition: {
				key: 'new-checkout',
				type: 'boolean',
				enabled: true,
				variations: [
					{ id: 'true', value: true },
					{ id: 'false', value: false }
				],
				offVariation: 'false',
				rules: [],
				fallthrough: { variation: 'false' }
			},
			environmentIds: ['env-prod']
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
		expect(mocks.goto).toHaveBeenCalledWith('/dashboard/flags/new-checkout');
	});

	test('goes to the dashboard when the flag is not in the selected environment', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'x');
		await screen.getByRole('checkbox', { name: 'Development' }).click();
		await screen.getByRole('button', { name: 'Create flag' }).click();

		expect(sentBody().environmentIds).toEqual(['env-dev']);
		expect(mocks.goto).toHaveBeenCalledWith('/dashboard');
	});

	test('changing the type resets the variations and serves the first one', async () => {
		const screen = await renderPage();

		await screen.getByLabelText(/^Type/).selectOptions('integer');
		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'limit');
		await userEvent.fill(screen.getByLabelText('Variation value'), '42');
		await screen.getByRole('button', { name: 'Create flag' }).click();

		expect(sentBody().definition).toMatchObject({
			type: 'integer',
			enabled: false,
			variations: [{ id: 'variation-1', value: 42 }],
			offVariation: 'variation-1',
			fallthrough: { variation: 'variation-1' }
		});
	});

	test('refuses a variation value that does not fit the type', async () => {
		const screen = await renderPage();

		await screen.getByLabelText(/^Type/).selectOptions('json');
		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'config');
		await userEvent.fill(screen.getByLabelText('Variation value'), '{not json');
		await screen.getByRole('button', { name: 'Create flag' }).click();

		await expect
			.element(screen.getByText("A variation's value isn't valid for this flag type."))
			.toBeInTheDocument();
		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows the backend error and stays on the page', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'exists', code: ErrorCode.ConflictFlagExists });
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'dup');
		await screen.getByRole('button', { name: 'Create flag' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.ConflictFlagExists)))
			.toBeInTheDocument();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
