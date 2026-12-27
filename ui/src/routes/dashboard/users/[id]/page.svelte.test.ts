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

const user = { id: 'u 1', username: 'dev1', groupIds: ['g1'], active: true };
const groups = [
	{ id: 'g1', name: 'Editors' },
	{ id: 'g2', name: 'Viewers' }
];

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		data: { user, groups, isAdmin: true, permissions: [], ...data },
		params: { id: user.id }
	} as unknown as Props);
}

function sentBody() {
	return JSON.parse(mocks.apiRequest.mock.calls[0][1].body);
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('user detail page', () => {
	test('saves the edited user, group membership and status', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Username'), 'dev-one');
		await userEvent.fill(screen.getByLabelText('New password'), 'n3w-pass');
		await screen.getByRole('checkbox', { name: 'Editors' }).click();
		await screen.getByRole('checkbox', { name: 'Viewers' }).click();
		await screen.getByRole('checkbox', { name: 'Active' }).click();
		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/users/u%201');
		expect(sentBody()).toEqual({
			username: 'dev-one',
			password: 'n3w-pass',
			active: false,
			groupIds: ['g2']
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('leaves group membership out when there are no groups to show', async () => {
		const screen = await renderPage({ groups: [] });

		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(sentBody()).toEqual({ username: 'dev1', password: '', active: true });
	});

	test('shows a save error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'taken', code: ErrorCode.ConflictUsernameTaken });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.ConflictUsernameTaken)))
			.toBeInTheDocument();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('is read-only without users:update, and only admins can delete', async () => {
		const screen = await renderPage({ isAdmin: false, permissions: ['users:read'] });

		await expect.element(screen.getByLabelText('Username')).toBeDisabled();
		await expect
			.element(screen.getByRole('button', { name: 'Save changes' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
	});

	test('deletes after confirming and returns to the users list', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/users/u%201', { method: 'DELETE' });
		await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith('/dashboard/users'));
	});

	test('shows a delete error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'last admin', code: ErrorCode.BusinessLastAdmin });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BusinessLastAdmin)))
			.toBeInTheDocument();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
