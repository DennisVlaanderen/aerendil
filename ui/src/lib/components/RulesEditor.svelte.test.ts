import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { Rule, SegmentRule } from '#lib/flags.ts';
import RulesEditor from './RulesEditor.svelte';

type Props = {
	rules: (Rule | SegmentRule)[];
	variationIds?: string[];
	segments?: string[] | null;
	disabled?: boolean;
};

async function setup(initial: Props) {
	const props = $state(initial);
	return { props, screen: await render(RulesEditor, props) };
}

const flagRule = (id: string): Rule => ({
	id,
	match: 'all',
	conditions: [],
	serve: { variation: 'on' }
});

describe('RulesEditor', () => {
	test('says so when there are no rules', async () => {
		const { screen } = await setup({ rules: [] });

		await expect.element(screen.getByText('No rules yet.')).toBeInTheDocument();
	});

	test('adds a flag rule serving the first variation', async () => {
		const { props, screen } = await setup({ rules: [], variationIds: ['on', 'off'] });

		await screen.getByRole('button', { name: 'Add rule' }).click();

		expect(props.rules).toEqual([
			{ id: 'rule-1', match: 'all', conditions: [], serve: { variation: 'on' } }
		]);
		await expect.element(screen.getByText('Serve', { exact: true })).toBeInTheDocument();
	});

	test('adds a segment rule without description or serve', async () => {
		const { props, screen } = await setup({ rules: [] });

		await screen.getByRole('button', { name: 'Add rule' }).click();

		expect(props.rules).toEqual([{ id: 'rule-1', match: 'all', conditions: [] }]);
		await expect.element(screen.getByLabelText('Description (optional)')).not.toBeInTheDocument();
	});

	test('moves rules up and down, disabling the move past either end', async () => {
		const { props, screen } = await setup({
			rules: [flagRule('a'), flagRule('b'), flagRule('c')],
			variationIds: ['on']
		});
		const ids = () => props.rules.map((r) => r.id);

		await expect
			.element(screen.getByRole('button', { name: 'Move rule up' }).nth(0))
			.toBeDisabled();
		await expect
			.element(screen.getByRole('button', { name: 'Move rule down' }).nth(2))
			.toBeDisabled();

		await screen.getByRole('button', { name: 'Move rule down' }).nth(0).click();
		expect(ids()).toEqual(['b', 'a', 'c']);

		await screen.getByRole('button', { name: 'Move rule up' }).nth(2).click();
		expect(ids()).toEqual(['b', 'c', 'a']);
	});

	test('removes a rule', async () => {
		const { props, screen } = await setup({ rules: [flagRule('a'), flagRule('b')] });

		await screen.getByRole('button', { name: 'Remove rule' }).nth(0).click();

		expect(props.rules.map((r) => r.id)).toEqual(['b']);
	});

	test('binds the description and match mode', async () => {
		const { props, screen } = await setup({ rules: [flagRule('a')], variationIds: ['on'] });

		await userEvent.fill(screen.getByLabelText('Description (optional)'), 'Beta users');
		await screen.getByRole('combobox', { name: 'Match' }).selectOptions('any');

		expect(props.rules[0]).toMatchObject({ description: 'Beta users', match: 'any' });
	});

	test('offers inSegment to conditions only when segments are given', async () => {
		const { screen } = await setup({
			rules: [{ id: 'a', match: 'all', conditions: [{ attribute: 'x', op: 'in', values: [] }] }],
			segments: ['beta']
		});

		const options = screen.getByLabelText('Operator').element().querySelectorAll('option');
		expect([...options].map((o) => o.value)).toContain('inSegment');
	});

	test('shows no edit buttons when disabled', async () => {
		const { screen } = await setup({
			rules: [flagRule('a')],
			variationIds: ['on'],
			disabled: true
		});

		await expect.element(screen.getByLabelText('Rule id')).toBeDisabled();
		await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
	});
});
