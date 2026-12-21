import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

type PageProps = ComponentProps<typeof Page>;

const users = [
	{ id: 'u1', username: 'dev1', groupIds: [], active: true },
	{ id: 'u2', username: 'viewer', groupIds: [], active: false }
];

function renderPage() {
	// The page reads users, groups and the permission fields; the rest of the
	// layout data is not needed.
	return render(Page, {
		data: { users, groups: [], isAdmin: true, permissions: [] },
		params: {}
	} as unknown as PageProps);
}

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
