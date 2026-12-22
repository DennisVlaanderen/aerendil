import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { Segment } from '#lib/flags.ts';
import SegmentForm from './SegmentForm.svelte';

type Props = {
	segment: Partial<Segment>;
	creating?: boolean;
	disabled?: boolean;
	saving?: boolean;
	error?: string;
};

async function setup(initial: Props) {
	const onsave = vi.fn();
	const props = $state({ submitLabel: 'Save', onsave, ...initial });
	return { props, onsave, screen: await render(SegmentForm, props) };
}

describe('SegmentForm', () => {
	test('sends the trimmed key and one targeting key per line', async () => {
		const { onsave, screen } = await setup({ segment: {}, creating: true });

		await userEvent.fill(screen.getByLabelText('Key', { exact: true }), '  beta  ');
		await userEvent.fill(screen.getByLabelText('Name'), 'Beta testers');
		await userEvent.fill(screen.getByLabelText(/^Included/), 'u-1\n  u-2  \n\n');
		await userEvent.fill(screen.getByLabelText(/^Excluded/), 'u-3');
		await screen.getByRole('button', { name: 'Save' }).click();

		expect(onsave).toHaveBeenCalledWith({
			key: 'beta',
			name: 'Beta testers',
			included: ['u-1', 'u-2'],
			excluded: ['u-3'],
			rules: []
		});
	});

	test('only lets the key be edited on create', async () => {
		const { screen } = await setup({ segment: { key: 'beta' } });

		await expect.element(screen.getByLabelText('Key', { exact: true })).not.toBeInTheDocument();
	});

	test('sends rules added in the editor, without inSegment or serve', async () => {
		const { onsave, screen } = await setup({ segment: { key: 'beta' } });

		await screen.getByRole('button', { name: 'Add rule' }).click();
		await screen.getByRole('button', { name: 'Save' }).click();

		expect(onsave.mock.calls[0][0].rules).toEqual([{ id: 'rule-1', match: 'all', conditions: [] }]);
	});

	test('resets the draft when the saved segment changes', async () => {
		const { props, screen } = await setup({ segment: { key: 'beta', name: 'Old' } });

		await userEvent.fill(screen.getByLabelText('Name'), 'Unsaved edit');
		props.segment = { key: 'beta', name: 'Saved', included: ['u-9'] };

		await expect.element(screen.getByLabelText('Name')).toHaveValue('Saved');
		await expect.element(screen.getByLabelText(/^Included/)).toHaveValue('u-9');
	});

	test('shows the error', async () => {
		const { screen } = await setup({ segment: {}, error: 'Key already exists' });

		await expect.element(screen.getByText('Key already exists')).toBeInTheDocument();
	});

	test('disables submit while saving', async () => {
		const { screen } = await setup({ segment: {}, saving: true });

		await expect.element(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
	});

	test('has no submit button when disabled', async () => {
		const { screen } = await setup({ segment: { key: 'beta' }, disabled: true });

		await expect.element(screen.getByLabelText('Name')).toBeDisabled();
		await expect.element(screen.getByRole('button', { name: 'Save' })).not.toBeInTheDocument();
	});
});
