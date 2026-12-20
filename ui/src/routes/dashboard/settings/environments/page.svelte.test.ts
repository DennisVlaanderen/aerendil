import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

type PageProps = ComponentProps<typeof Page>;

const environments = [
	{ id: 'dev', name: 'Development', order: 0, color: '' },
	{ id: 'stg', name: 'Staging', order: 1, color: '' },
	{ id: 'prd', name: 'Production', order: 2, color: '' }
];

function renderPage() {
	// The page only reads data.environments; the layout data and params are not needed.
	return render(Page, { data: { environments }, params: {} } as unknown as PageProps);
}

describe('environments settings page', () => {
	test('does not show an "Order" label next to environment names', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Development', { exact: true })).toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/Order\s*:/);
	});

	test('lists environments in the order they are loaded', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Production', { exact: true })).toBeInTheDocument();
		const names = [...screen.container.querySelectorAll('strong')].map((el) => el.textContent);
		expect(names).toEqual(['Development', 'Staging', 'Production']);
	});
});
