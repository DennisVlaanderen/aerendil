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

const segment = {
	environmentId: 'env-prod',
	key: 'beta',
	name: 'Beta testers',
	revision: 7,
	included: ['u-1'],
	excluded: [],
	rules: []
};
const url = '/bff/segments/beta?environmentId=env-prod';
const allPermissions = ['segments:read', 'segments:update', 'segments:delete'];

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		data: { isAdmin: false, permissions: allPermissions, flags: [], segment, ...data },
		params: { key: 'beta' }
	} as unknown as Props);
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('segment detail page', () => {
	test('saves with the loaded revision', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Name'), 'Beta');
		await screen.getByRole('button', { name: 'Save changes' }).click();

		const [calledUrl, init] = mocks.apiRequest.mock.calls[0];
		expect(calledUrl).toBe(url);
		expect(init.method).toBe('PUT');
		expect(JSON.parse(init.body)).toEqual({
			key: 'beta',
			name: 'Beta',
			included: ['u-1'],
			excluded: [],
			rules: [],
			revision: 7
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('shows a save error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'stale', code: ErrorCode.NotFoundSegment });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.NotFoundSegment)))
			.toBeInTheDocument();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('is read-only without segments:update or segments:delete', async () => {
		const screen = await renderPage({ permissions: ['segments:read'] });

		await expect.element(screen.getByLabelText('Name')).toBeDisabled();
		await expect
			.element(screen.getByRole('button', { name: 'Save changes' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
	});

	test('links the flags that use it and blocks the delete', async () => {
		const screen = await renderPage({
			flags: [
				{
					key: 'new-checkout',
					rules: [{ id: 'r', conditions: [{ op: 'inSegment', values: ['beta'] }] }]
				}
			]
		});

		await expect
			.element(screen.getByRole('link', { name: 'new-checkout' }))
			.toHaveAttribute('href', '/dashboard/flags/new-checkout');
		await expect
			.element(
				screen.getByText('Remove this segment from the flags that use it before deleting it.')
			)
			.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
	});

	test('says no flags use an unused segment', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Used by: no flags')).toBeInTheDocument();
	});

	test('deletes after confirming and returns to the segment list', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith(url, { method: 'DELETE' });
		await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith('/dashboard/segments'));
	});

	test('shows a delete error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'in use', code: ErrorCode.ConflictSegmentInUse });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.ConflictSegmentInUse)))
			.toBeInTheDocument();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
