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

type PageProps = ComponentProps<typeof Page>;

const environments = [
	{ id: 'dev', name: 'Development', order: 0, color: '' },
	{ id: 'stg', name: 'Staging', order: 1, color: '' },
	{ id: 'prd', name: 'Production', order: 2, color: '' }
];

function renderPage(list = environments) {
	// The page only reads data.environments; the layout data and params are not needed.
	return render(Page, { data: { environments: list }, params: {} } as unknown as PageProps);
}

function sentBody() {
	return JSON.parse(mocks.apiRequest.mock.calls[0][1].body);
}

beforeEach(() => {
	vi.clearAllMocks();
	toast.dismiss();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('environments settings page', () => {
	test('does not show an "Order" label next to environment names', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Development', { exact: true })).toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/Order\s*:/);
	});

	test('lists environments in the order they are loaded', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Production', { exact: true })).toBeInTheDocument();
		const names = [...screen.container.querySelectorAll('strong')].map((el) => el.textContent);
		expect(names).toEqual(['Development', 'Staging', 'Production']);
	});

	test('says so when there are no environments', async () => {
		const screen = await renderPage([]);

		await expect.element(screen.getByText('No environments yet.')).toBeInTheDocument();
	});

	test('shows a colour dot only for an environment with a valid colour', async () => {
		const screen = await renderPage([
			{ id: 'dev', name: 'Development', order: 0, color: '4' },
			{ id: 'prd', name: 'Production', order: 1, color: '#nope' }
		]);

		await expect.element(screen.getByText('Development', { exact: true })).toBeInTheDocument();
		const dots = screen.container.querySelectorAll<HTMLElement>('span.rounded-full[aria-hidden]');
		expect([...dots].map((dot) => dot.style.backgroundColor)).toEqual(['rgb(34, 197, 94)']);
	});

	test('saves an edited environment', async () => {
		const screen = await renderPage([{ id: 'dev', name: 'Development', order: 0, color: '' }]);

		await userEvent.fill(screen.getByRole('textbox').nth(0), 'Dev');
		await screen.getByRole('radio', { name: 'Blue' }).nth(0).click();
		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/environments/dev');
		expect(mocks.apiRequest.mock.calls[0][1].method).toBe('PUT');
		expect(sentBody()).toEqual({ name: 'Dev', color: '5' });
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a save error under that environment', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestBody });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Save changes' }).nth(1).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestBody)))
			.toBeInTheDocument();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('deletes an environment after confirming', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).nth(1).click();
		await expect
			.element(screen.getByRole('dialog'))
			.toMatchTextContent('This will permanently delete Staging.');
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/environments/stg', { method: 'DELETE' });
		await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
	});

	test('sends nothing when the delete is cancelled', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).nth(0).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows a refused delete as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'last', code: ErrorCode.BusinessLastEnvironment });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).nth(0).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.BusinessLastEnvironment))
		);
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('creates an environment and clears the form, colour included', async () => {
		const screen = await renderPage([]);

		await userEvent.fill(screen.getByLabelText('Name'), 'QA');
		await screen.getByRole('radio', { name: 'Violet' }).click();
		await screen.getByRole('button', { name: 'Create environment' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/environments');
		expect(sentBody()).toEqual({ name: 'QA', color: '6' });
		await expect.element(screen.getByLabelText('Name')).toHaveValue('');
		await expect.element(screen.getByRole('radio', { name: 'Violet' })).not.toBeChecked();
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a create error and keeps the input', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestBody });
		const screen = await renderPage([]);

		await userEvent.fill(screen.getByLabelText('Name'), 'QA');
		await screen.getByRole('button', { name: 'Create environment' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestBody)))
			.toBeInTheDocument();
		await expect.element(screen.getByLabelText('Name')).toHaveValue('QA');
	});
});
