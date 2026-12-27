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

const users = [
	{ id: 'u1', username: 'dev1', groupIds: ['g1', 'g2'], active: true },
	{ id: 'u2', username: 'viewer', groupIds: [], active: false }
];
const groups = [
	{ id: 'g1', name: 'Editors' },
	{ id: 'g2', name: 'Viewers' }
];

function renderPage(data: Record<string, unknown> = {}) {
	// The page reads users, groups and the permission fields; the rest of the
	// layout data is not needed.
	return render(Page, {
		data: { users, groups, isAdmin: true, permissions: [], ...data },
		params: {}
	} as unknown as PageProps);
}

beforeEach(() => {
	vi.clearAllMocks();
	toast.dismiss();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('users list row actions', () => {
	test('name the toggle button after the user it acts on', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByRole('button', { name: 'Disable dev1' })).toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Enable viewer' })).toBeInTheDocument();
	});

	test('name the details link after the user it opens', async () => {
		const screen = await renderPage();

		await expect
			.element(screen.getByRole('link', { name: 'View details for dev1' }))
			.toBeInTheDocument();
		await expect
			.element(screen.getByRole('link', { name: 'View details for viewer' }))
			.toBeInTheDocument();
	});
});

describe('users list', () => {
	test('says so when there are no users', async () => {
		const screen = await renderPage({ users: [] });

		await expect.element(screen.getByText('No users yet.')).toBeInTheDocument();
	});

	test("shows each user's status and group names", async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Editors, Viewers')).toBeInTheDocument();
		await expect.element(screen.getByText('No groups')).toBeInTheDocument();
		await expect.element(screen.getByText('Active', { exact: true })).toBeInTheDocument();
		await expect.element(screen.getByText('Inactive')).toBeInTheDocument();
	});

	test('hides the toggle and create form without users:update or users:create', async () => {
		const screen = await renderPage({ isAdmin: false, permissions: ['users:read'] });

		await expect
			.element(screen.getByRole('button', { name: 'Disable dev1' }))
			.not.toBeInTheDocument();
		await expect
			.element(screen.getByRole('button', { name: 'Create user' }))
			.not.toBeInTheDocument();
	});
});

describe('enabling and disabling a user', () => {
	test('disables an active user after confirming, keeping their groups', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Disable dev1' }).click();
		await expect.element(screen.getByRole('dialog')).toMatchTextContent('Disable user?');
		await screen.getByRole('dialog').getByRole('button', { name: 'Disable' }).click();

		await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
		const [url, init] = mocks.apiRequest.mock.calls[0];
		expect(url).toBe('/bff/users/u1');
		expect(init.method).toBe('PUT');
		expect(JSON.parse(init.body)).toEqual({ username: 'dev1', password: '', active: false });
	});

	test('enables an inactive user after confirming', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Enable viewer' }).click();
		await expect.element(screen.getByRole('dialog')).toMatchTextContent('Enable user?');
		await screen.getByRole('dialog').getByRole('button', { name: 'Enable' }).click();

		await vi.waitFor(() => expect(mocks.apiRequest).toHaveBeenCalled());
		expect(JSON.parse(mocks.apiRequest.mock.calls[0][1].body)).toMatchObject({ active: true });
	});

	test('sends nothing when the confirm is cancelled', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Disable dev1' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows a failed toggle as a toast', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'last admin', code: ErrorCode.BusinessLastAdmin });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Disable dev1' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Disable' }).click();

		await vi.waitFor(() =>
			expect(toast.message).toBe(resolveErrorMessage(ErrorCode.BusinessLastAdmin))
		);
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});
});

describe('creating a user', () => {
	async function fillAndSubmit(screen: Awaited<ReturnType<typeof renderPage>>) {
		await userEvent.fill(screen.getByLabelText('Username'), 'carol');
		await userEvent.fill(screen.getByLabelText('Initial password'), 's3cret-pass');
		await screen.getByRole('checkbox', { name: 'Viewers' }).click();
		await screen.getByRole('button', { name: 'Create user' }).click();
	}

	test('posts the user with the picked groups and clears the form', async () => {
		const screen = await renderPage();

		await fillAndSubmit(screen);

		const [url, init] = mocks.apiRequest.mock.calls[0];
		expect(url).toBe('/bff/users');
		expect(JSON.parse(init.body)).toEqual({
			username: 'carol',
			password: 's3cret-pass',
			groupIds: ['g2']
		});
		await expect.element(screen.getByLabelText('Username')).toHaveValue('');
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows the backend error and keeps the input', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'taken', code: ErrorCode.ConflictUsernameTaken });
		const screen = await renderPage();

		await fillAndSubmit(screen);

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.ConflictUsernameTaken)))
			.toBeInTheDocument();
		await expect.element(screen.getByLabelText('Username')).toHaveValue('carol');
	});

	test('offers no group picker when there are no groups', async () => {
		const screen = await renderPage({ groups: [] });

		await expect.element(screen.getByText('Groups', { exact: true })).not.toBeInTheDocument();
	});
});
