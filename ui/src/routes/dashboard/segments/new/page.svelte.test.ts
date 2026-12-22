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

function renderPage() {
	return render(Page, {
		data: {
			environments: [{ id: 'env-prod', name: 'Production' }],
			selectedEnvironmentId: 'env-prod'
		},
		params: {}
	} as unknown as Props);
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('new segment page', () => {
	test('names the environment the segment is created in', async () => {
		const screen = await renderPage();

		await expect
			.element(screen.getByText('Creates the segment in Production.'))
			.toBeInTheDocument();
	});

	test('creates the segment in the selected environment and opens it', async () => {
		mocks.apiRequest.mockResolvedValue({ data: {} });
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'beta testers');
		await screen.getByRole('button', { name: 'Create segment' }).click();

		const [url, init] = mocks.apiRequest.mock.calls[0];
		expect(url).toBe('/bff/segments');
		expect(JSON.parse(init.body)).toMatchObject({ key: 'beta testers', environmentId: 'env-prod' });
		expect(mocks.invalidateAll).toHaveBeenCalled();
		expect(mocks.goto).toHaveBeenCalledWith('/dashboard/segments/beta%20testers');
	});

	test('shows the backend error and stays on the page', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'exists', code: ErrorCode.ConflictSegmentExists });
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), 'beta');
		await screen.getByRole('button', { name: 'Create segment' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.ConflictSegmentExists)))
			.toBeInTheDocument();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
