import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

type Props = ComponentProps<typeof Page>;
type Data = Props['data'];

function pageData(): Data {
	return {
		isAdmin: true,
		permissions: [],
		environments: [{ id: 'prod', name: 'Production' }],
		selectedEnvironmentId: 'prod',
		segmentKeys: [],
		flag: {
			environmentId: 'prod',
			key: 'new-checkout',
			type: 'boolean',
			enabled: true,
			revision: 14,
			variations: [
				{ id: 'on', value: true },
				{ id: 'off', value: false }
			],
			offVariation: 'off',
			rules: [],
			fallthrough: { variation: 'on' }
		}
	} as unknown as Data;
}

function renderPage() {
	return render(Page, { data: pageData(), params: { key: 'new-checkout' } } as Props);
}

describe('flag detail page', () => {
	test('labels the Raft-derived number as a revision and explains it', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Revision', { exact: true })).toBeInTheDocument();
		await expect.element(screen.getByText('14', { exact: true })).toBeInTheDocument();
		await expect
			.element(
				screen.getByText('Changes whenever this flag is saved. Useful when reporting an issue.')
			)
			.toBeInTheDocument();
		await expect.element(screen.getByText('Version', { exact: true })).not.toBeInTheDocument();
	});

	test('shows an inline error when the evaluate attributes are not JSON', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Targeting key'), 'user-1');
		await userEvent.fill(screen.getByLabelText('Attributes (JSON object)'), '{not json');
		await userEvent.click(screen.getByRole('button', { name: 'Evaluate' }));

		await expect
			.element(screen.getByText('The attributes must be a valid JSON object.'))
			.toBeInTheDocument();
	});
});
