import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/dashboard'), data: {}, route: { id: '/dashboard' } }
}));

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
		children: createRawSnippet(() => ({ render: () => '<h1>Page content</h1>' }))
		// The layout's full LayoutData (session fields, ...) isn't needed here.
	} as never);
}

describe('dashboard layout skip link', () => {
	test('is the first focusable element and targets the main content', async () => {
		const screen = await renderLayout();
		const skipLink = screen.getByRole('link', { name: 'Skip to content' });

		await expect.element(skipLink).toHaveAttribute('href', '#content');
		const firstFocusable = screen.container.querySelector('a[href], button, input, select');
		expect(firstFocusable).toBe(skipLink.element());
	});

	test('becomes visible when it receives focus', async () => {
		const screen = await renderLayout();
		const skipLink = screen.getByRole('link', { name: 'Skip to content' });

		(skipLink.element() as HTMLElement).focus();
		await expect.element(skipLink).toHaveFocus();
		expect(skipLink.element().getBoundingClientRect().width).toBeGreaterThan(1);
	});

	test('gives <main> the target id and makes it focusable', async () => {
		const screen = await renderLayout();
		const main = screen.getByRole('main');

		await expect.element(main).toHaveAttribute('id', 'content');
		await expect.element(main).toHaveAttribute('tabindex', '-1');
	});
});
