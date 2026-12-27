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

const admin = {
	id: 'admin',
	name: 'Admin',
	system: true,
	permissions: [],
	environmentIds: []
};
const editors = {
	id: 'g1',
	name: 'Editors',
	system: false,
	permissions: ['flags:read'],
	environmentIds: ['env-dev']
};
const environments = [
	{ id: 'env-dev', name: 'Development' },
	{ id: 'env-prod', name: 'Production' }
];

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		data: {
			groups: [admin, editors],
			allPermissions: ['flags:read', 'flags:write'],
			environments,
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

describe('groups page', () => {
	test('says so when there are no groups', async () => {
		const screen = await renderPage({ groups: [] });

		await expect.element(screen.getByText('No groups yet.')).toBeInTheDocument();
	});

	test('marks the Admin group as protected and offers no edit or delete for it', async () => {
		const screen = await renderPage({ groups: [admin] });

		await expect.element(screen.getByText('Protected')).toBeInTheDocument();
		await expect
			.element(screen.getByText("The Admin group can't be edited or deleted."))
			.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		await expect
			.element(screen.getByRole('button', { name: 'Save changes' }))
			.not.toBeInTheDocument();
	});

	test("checks a group's current permissions and environments", async () => {
		const screen = await renderPage({ groups: [editors] });

		await expect.element(screen.getByRole('checkbox', { name: 'flags:read' }).nth(0)).toBeChecked();
		await expect
			.element(screen.getByRole('checkbox', { name: 'flags:write' }).nth(0))
			.not.toBeChecked();
		await expect
			.element(screen.getByRole('checkbox', { name: 'Development' }).nth(0))
			.toBeChecked();
	});

	test('saves an edited group', async () => {
		const screen = await renderPage({ groups: [editors] });

		await userEvent.fill(screen.getByRole('textbox').nth(0), 'Flag editors');
		await screen.getByRole('checkbox', { name: 'flags:write' }).nth(0).click();
		await screen.getByRole('checkbox', { name: 'Production' }).nth(0).click();
		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/groups/g1');
		expect(mocks.apiRequest.mock.calls[0][1].method).toBe('PUT');
		expect(sentBody()).toEqual({
			name: 'Flag editors',
			permissions: ['flags:read', 'flags:write'],
			environmentIds: ['env-dev', 'env-prod']
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a save error under that group', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestBody });
		const screen = await renderPage({ groups: [editors] });

		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestBody)))
			.toBeInTheDocument();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('deletes a group after confirming', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await expect
			.element(screen.getByRole('dialog'))
			.toMatchTextContent('This will permanently delete Editors.');
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
		expect(mocks.apiRequest).toHaveBeenCalledWith('/bff/groups/g1', { method: 'DELETE' });
	});

	test('sends nothing when the delete is cancelled', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows a failed delete as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'nope', code: ErrorCode.AuthForbidden });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.AuthForbidden))
		);
	});

	test('creates a group and clears the form', async () => {
		const screen = await renderPage({ groups: [] });

		await userEvent.fill(screen.getByLabelText('Name'), 'Viewers');
		await screen.getByRole('checkbox', { name: 'flags:read' }).click();
		await screen.getByRole('checkbox', { name: 'Production' }).click();
		await screen.getByRole('button', { name: 'Create group' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe('/bff/groups');
		expect(sentBody()).toEqual({
			name: 'Viewers',
			permissions: ['flags:read'],
			environmentIds: ['env-prod']
		});
		await expect.element(screen.getByLabelText('Name')).toHaveValue('');
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a create error and keeps the input', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'bad', code: ErrorCode.BadRequestBody });
		const screen = await renderPage({ groups: [] });

		await userEvent.fill(screen.getByLabelText('Name'), 'Viewers');
		await screen.getByRole('button', { name: 'Create group' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.BadRequestBody)))
			.toBeInTheDocument();
		await expect.element(screen.getByLabelText('Name')).toHaveValue('Viewers');
	});
});
