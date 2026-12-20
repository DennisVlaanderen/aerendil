import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

const mockPage = vi.hoisted(() => ({
	status: 500,
	error: { message: '' } as { message: string } | null
}));

vi.mock('$app/state', () => ({ page: mockPage }));

import ErrorPage from './+error.svelte';

describe('dashboard error page', () => {
	beforeEach(() => {
		mockPage.status = 500;
		mockPage.error = { message: '' };
	});

	test('shows the neutral no-access layout for a 403', async () => {
		mockPage.status = 403;
		mockPage.error = { message: 'You do not have permission to view users.' };

		const screen = await render(ErrorPage);

		await expect
			.element(screen.getByRole('heading', { name: "You don't have access to this page" }))
			.toBeInTheDocument();
		await expect
			.element(screen.getByText('You do not have permission to view users.'))
			.toBeInTheDocument();
		await expect
			.element(screen.getByText('Ask an administrator to add you to a group that has access.'))
			.toBeInTheDocument();
		await expect.element(screen.getByText('Error 403')).not.toBeInTheDocument();
		await expect.element(screen.getByText('Something went wrong')).not.toBeInTheDocument();
		expect(screen.container.querySelector('.icon-\\[lucide--lock\\]')).not.toBeNull();
		expect(screen.container.querySelector('.icon-\\[lucide--circle-alert\\]')).toBeNull();
		await expect
			.element(screen.getByRole('link', { name: 'Back to dashboard' }))
			.toBeInTheDocument();
	});

	test('keeps the error layout for a 500', async () => {
		mockPage.error = { message: 'Internal Error' };

		const screen = await render(ErrorPage);

		await expect.element(screen.getByText('Error 500')).toBeInTheDocument();
		await expect
			.element(screen.getByRole('heading', { name: 'Something went wrong' }))
			.toBeInTheDocument();
		await expect.element(screen.getByText('Internal Error')).toBeInTheDocument();
		await expect
			.element(screen.getByText('Ask an administrator to add you to a group that has access.'))
			.not.toBeInTheDocument();
		expect(screen.container.querySelector('.icon-\\[lucide--circle-alert\\]')).not.toBeNull();
		expect(screen.container.querySelector('.icon-\\[lucide--lock\\]')).toBeNull();
		await expect
			.element(screen.getByRole('link', { name: 'Back to dashboard' }))
			.toBeInTheDocument();
	});
});
