import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import { ErrorCode, resolveErrorMessage } from '#lib/errors.ts';
import { toast } from '#lib/toast.svelte.ts';
import Page from './+page.svelte';

const mocks = vi.hoisted(() => ({ invalidateAll: vi.fn(), apiRequest: vi.fn() }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock('#lib/client/api.ts', () => ({ apiRequest: mocks.apiRequest }));

type Props = ComponentProps<typeof Page>;

const billing = {
	id: 'c1',
	name: 'billing',
	environmentId: 'env-prod',
	scopes: ['flags:read'],
	active: true
};

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		data: {
			applicationCredentials: [billing],
			environments: [{ id: 'env-prod', name: 'Production', color: '#ef4444' }],
			selectedEnvironmentId: 'env-prod',
			...data
		},
		params: {}
	} as unknown as Props);
}

function sentBody() {
	return JSON.parse(mocks.apiRequest.mock.calls[0][1].body);
}

beforeEach(() => {
	vi.clearAllMocks();
	toast.dismiss();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('application credentials page', () => {
	test('names the selected environment', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Environment: Production')).toBeInTheDocument();
		await expect.element(screen.getByText('Created in: Production')).toBeInTheDocument();
	});

	test('says so when there are no credentials', async () => {
		const screen = await renderPage({ applicationCredentials: [] });

		await expect.element(screen.getByText('No application credentials yet.')).toBeInTheDocument();
	});

	test('blocks creating without a selected environment', async () => {
		const screen = await renderPage({ selectedEnvironmentId: undefined });

		await expect
			.element(
				screen.getByText('Select an environment in the header before creating a credential.')
			)
			.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Create credential' })).toBeDisabled();
	});

	test('creates a credential in the selected environment and reveals its secret once', async () => {
		mocks.apiRequest.mockResolvedValue({ data: { id: 'c2', clientSecret: 'shh-123' } });
		const screen = await renderPage({ applicationCredentials: [] });

		await userEvent.fill(screen.getByLabelText('Name'), 'checkout');
		await screen.getByRole('checkbox', { name: 'Read flags' }).click();
		await screen.getByRole('button', { name: 'Create credential' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/application-credentials');
		expect(sentBody()).toEqual({
			name: 'checkout',
			environmentId: 'env-prod',
			scopes: ['flags:read']
		});
		await expect.element(screen.getByText('Client secret created')).toBeInTheDocument();
		await expect.element(screen.getByText('c2', { exact: true })).toBeInTheDocument();
		await expect.element(screen.getByText('shh-123')).toBeInTheDocument();
		await expect.element(screen.getByLabelText('Name')).toHaveValue('');

		await screen.getByRole('button', { name: 'Done' }).click();
		await expect.element(screen.getByText('shh-123')).not.toBeInTheDocument();
	});

	test('copies the revealed secret', async () => {
		const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
		mocks.apiRequest.mockResolvedValue({ data: { id: 'c2', clientSecret: 'shh-123' } });
		const screen = await renderPage({ applicationCredentials: [] });

		await userEvent.fill(screen.getByLabelText('Name'), 'checkout');
		await screen.getByRole('button', { name: 'Create credential' }).click();
		await screen.getByRole('button', { name: 'Copy' }).click();

		expect(writeText).toHaveBeenCalledWith('shh-123');
		await expect.element(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
	});

	test('shows a create error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestUnknownScope });
		const screen = await renderPage({ applicationCredentials: [] });

		await userEvent.fill(screen.getByLabelText('Name'), 'checkout');
		await screen.getByRole('button', { name: 'Create credential' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestUnknownScope)))
			.toBeInTheDocument();
		await expect.element(screen.getByText('Client secret created')).not.toBeInTheDocument();
	});

	test('saves an edited credential in its own environment', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByRole('textbox').nth(0), 'billing-v2');
		await screen.getByRole('checkbox', { name: 'Write flags' }).nth(0).click();
		await screen.getByRole('checkbox', { name: 'Active' }).click();
		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/application-credentials/c1');
		expect(sentBody()).toEqual({
			name: 'billing-v2',
			environmentId: 'env-prod',
			scopes: ['flags:read', 'flags:write'],
			active: false
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a save error under that credential', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestUnknownScope });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestUnknownScope)))
			.toBeInTheDocument();
	});

	test('rotates the secret after confirming and reveals the new one', async () => {
		mocks.apiRequest.mockResolvedValue({ data: { id: 'c1', clientSecret: 'new-secret' } });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Rotate secret' }).click();
		await expect
			.element(screen.getByRole('dialog', { name: 'Rotate client secret?' }))
			.toBeVisible();
		await screen
			.getByRole('dialog', { name: 'Rotate client secret?' })
			.getByRole('button', { name: 'Rotate secret' })
			.click();

		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/application-credentials/c1/rotate', {
			method: 'POST'
		});
		await expect.element(screen.getByText('new-secret')).toBeInTheDocument();
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a failed rotate as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({
			error: 'gone',
			code: ErrorCode.NotFoundApplicationCredential
		});
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Rotate secret' }).click();
		await screen
			.getByRole('dialog', { name: 'Rotate client secret?' })
			.getByRole('button', { name: 'Rotate secret' })
			.click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.NotFoundApplicationCredential))
		);
	});

	test('deletes after confirming', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen
			.getByRole('dialog', { name: 'Delete credential?' })
			.getByRole('button', { name: 'Delete' })
			.click();

		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/application-credentials/c1', {
			method: 'DELETE'
		});
		await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
	});

	test('shows a failed delete as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'nope', code: ErrorCode.AuthForbidden });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen
			.getByRole('dialog', { name: 'Delete credential?' })
			.getByRole('button', { name: 'Delete' })
			.click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.AuthForbidden))
		);
	});

	test('sends nothing when a confirm is cancelled', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Rotate secret' }).click();
		await screen
			.getByRole('dialog', { name: 'Rotate client secret?' })
			.getByRole('button', { name: 'Cancel' })
			.click();

		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});
});
