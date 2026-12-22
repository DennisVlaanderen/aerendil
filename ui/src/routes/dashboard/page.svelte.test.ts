import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

type Props = ComponentProps<typeof Page>;

function renderPage(isAdmin: boolean) {
	return render(Page, { data: { isAdmin, username: 'alice' }, params: {} } as unknown as Props);
}

describe('dashboard home page', () => {
	test('welcomes an admin with the administrator view', async () => {
		const screen = await renderPage(true);

		await expect
			.element(screen.getByRole('heading', { name: 'Welcome, alice' }))
			.toBeInTheDocument();
		await expect.element(screen.getByText('Administrator view')).toBeInTheDocument();
		await expect.element(screen.getByText('Full administration')).toBeInTheDocument();
		await expect.element(screen.getByText('Ready to manage')).toBeInTheDocument();
	});

	test('shows a member the standard view', async () => {
		const screen = await renderPage(false);

		await expect.element(screen.getByText('Member view')).toBeInTheDocument();
		await expect.element(screen.getByText('Standard access')).toBeInTheDocument();
		await expect.element(screen.getByText('Ready to work')).toBeInTheDocument();
	});
});
