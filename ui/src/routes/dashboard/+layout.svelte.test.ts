import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { createRawSnippet } from 'svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/dashboard'), data: {}, route: { id: '/dashboard' } }
}));

import '../layout.css';
import DashboardLayout from './+layout.svelte';

function renderLayout() {
	return render(DashboardLayout, {
		data: {
			flags: [],
			username: 'admin',
			isAdmin: true,
			permissions: [],
			environments: [],
			selectedEnvironmentId: undefined
		},
		children: createRawSnippet(() => ({
			render: () => '<div><a href="/dashboard/flags/new">Page link</a></div>'
		}))
		// The layout's full LayoutData (session fields, ...) isn't needed here.
	} as never);
}

describe('dashboard layout keyboard order', () => {
	test('puts the page content before the sidebar in tab order', async () => {
		const screen = await renderLayout();
		const focusable = [...screen.container.querySelectorAll('a[href], button')];
		const pageLink = screen.getByRole('link', { name: 'Page link' }).element();
		const dashboardLink = screen.getByRole('link', { name: 'Dashboard' }).element();

		expect(focusable.indexOf(pageLink)).toBeLessThan(focusable.indexOf(dashboardLink));
	});

	test('still shows the sidebar to the left of the content', async () => {
		const screen = await renderLayout();
		const sidebar = screen.container.querySelector('aside')!.getBoundingClientRect();
		const main = screen.getByRole('main').element().getBoundingClientRect();

		expect(sidebar.right).toBeLessThanOrEqual(main.left);
	});

	test('Alt+N moves focus to the first sidebar link', async () => {
		const screen = await renderLayout();

		await userEvent.keyboard('{Alt>}n{/Alt}');

		await expect.element(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();
	});

	test('N without Alt does nothing', async () => {
		const screen = await renderLayout();

		await userEvent.keyboard('n');

		await expect.element(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveFocus();
	});
});
