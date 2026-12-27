import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

type Props = ComponentProps<typeof Page>;

const flagUsing = (key: string, segment: string) => ({
	key,
	rules: [{ id: 'r', conditions: [{ op: 'inSegment', values: [segment] }] }]
});

function renderPage(data: Record<string, unknown>) {
	return render(Page, {
		data: { isAdmin: false, permissions: [], flags: [], segments: [], ...data },
		params: {}
	} as unknown as Props);
}

describe('segments page', () => {
	test('says so when there are no segments', async () => {
		const screen = await renderPage({});

		await expect.element(screen.getByText('No segments yet.')).toBeInTheDocument();
	});

	test('lists each segment with a link and the flags that use it', async () => {
		const screen = await renderPage({
			segments: [
				{ key: 'beta', name: 'Beta testers' },
				{ key: 'staff', name: 'Staff' }
			],
			flags: [flagUsing('new-checkout', 'beta'), flagUsing('dark-mode', 'beta')]
		});

		await expect
			.element(screen.getByRole('link', { name: 'beta' }))
			.toHaveAttribute('href', '/dashboard/segments/beta');
		await expect.element(screen.getByText('new-checkout, dark-mode')).toBeInTheDocument();
		await expect.element(screen.getByRole('row', { name: /staff/ })).toMatchTextContent('—');
	});

	test('offers New segment only with segments:write', async () => {
		const reader = await renderPage({ permissions: ['segments:read'] });
		await expect.element(reader.getByRole('link', { name: 'New segment' })).not.toBeInTheDocument();
		reader.unmount();

		const writer = await renderPage({ permissions: ['segments:write'] });
		await expect
			.element(writer.getByRole('link', { name: 'New segment' }))
			.toHaveAttribute('href', '/dashboard/segments/new');
	});
});
