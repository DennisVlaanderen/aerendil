import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { Condition } from '#lib/flags.ts';
import ConditionsEditor from './ConditionsEditor.svelte';

async function setup(conditions: Condition[], segments: string[] | null = null, disabled = false) {
	const props = $state({ conditions, segments, disabled });
	return { props, screen: await render(ConditionsEditor, props) };
}

describe('ConditionsEditor', () => {
	test('adds an empty string condition', async () => {
		const { props, screen } = await setup([]);

		await screen.getByRole('button', { name: 'Add condition' }).click();

		expect(props.conditions).toMatchObject([{ attribute: '', op: 'in', values: [] }]);
		await expect.element(screen.getByLabelText('Value kind')).toHaveValue('string');
	});

	test('removes a condition', async () => {
		const { props, screen } = await setup([
			{ attribute: 'country', op: 'in', values: ['NL'] },
			{ attribute: 'plan', op: 'in', values: ['pro'] }
		]);

		await screen.getByRole('button', { name: 'Remove condition' }).first().click();

		expect(props.conditions).toMatchObject([{ attribute: 'plan', op: 'in', values: ['pro'] }]);
	});

	test('parses one value per line in the chosen kind', async () => {
		const { props, screen } = await setup([{ attribute: 'age', op: 'in', values: [] }]);

		await screen.getByLabelText('Value kind').selectOptions('number');
		await userEvent.fill(screen.getByLabelText('Values'), '18\n\n21');
		await userEvent.tab();

		expect(props.conditions[0].values).toEqual([18, 21]);
	});

	test('converts existing values when the kind changes', async () => {
		const { props, screen } = await setup([{ attribute: 'beta', op: 'in', values: ['true', 'x'] }]);

		await screen.getByLabelText('Value kind').selectOptions('boolean');

		expect(props.conditions[0].values).toEqual([true, false]);
	});

	test('switches to the only value kind an operator accepts', async () => {
		const { props, screen } = await setup([{ attribute: 'age', op: 'in', values: ['18'] }]);

		await screen.getByLabelText('Operator').selectOptions('gt');

		expect(props.conditions[0]).toMatchObject({ attribute: 'age', op: 'gt', values: [18] });
		await expect.element(screen.getByLabelText('Value kind')).not.toBeInTheDocument();
	});

	test('keeps the values when the new operator accepts their kind', async () => {
		const { props, screen } = await setup([{ attribute: 'email', op: 'in', values: ['a@x.nl'] }]);

		await screen.getByLabelText('Operator').selectOptions('endsWith');

		expect(props.conditions[0]).toMatchObject({
			attribute: 'email',
			op: 'endsWith',
			values: ['a@x.nl']
		});
	});

	test('hides inSegment when no segment list is given', async () => {
		const { screen } = await setup([{ attribute: 'a', op: 'in', values: [] }]);

		const options = screen.getByLabelText('Operator').element().querySelectorAll('option');
		expect([...options].map((o) => o.value)).not.toContain('inSegment');
	});

	test('picks segments with checkboxes and drops the attribute for inSegment', async () => {
		const { props, screen } = await setup(
			[{ attribute: 'a', op: 'in', values: [] }],
			['beta', 'staff']
		);

		await screen.getByLabelText('Operator').selectOptions('inSegment');
		await expect.element(screen.getByLabelText('Attribute')).not.toBeInTheDocument();
		await screen.getByRole('checkbox', { name: 'staff' }).click();
		await screen.getByRole('checkbox', { name: 'beta' }).click();
		await screen.getByRole('checkbox', { name: 'staff' }).click();

		expect(props.conditions[0]).toMatchObject({ op: 'inSegment', values: ['beta'] });
		expect(props.conditions[0]).not.toHaveProperty('attribute');
	});

	test('restores an empty attribute when leaving inSegment', async () => {
		const { props, screen } = await setup([{ op: 'inSegment', values: ['beta'] }], ['beta']);

		await screen.getByLabelText('Operator').selectOptions('contains');

		expect(props.conditions[0].attribute).toBe('');
		await expect.element(screen.getByLabelText('Attribute')).toBeInTheDocument();
	});

	test('still lists a referenced segment that is not in the environment', async () => {
		const { screen } = await setup([{ op: 'inSegment', values: ['gone'] }], []);

		await expect.element(screen.getByRole('checkbox', { name: 'gone' })).toBeChecked();
	});

	test('says so when the environment has no segments', async () => {
		const { screen } = await setup([{ op: 'inSegment', values: [] }], []);

		await expect.element(screen.getByText('No segments in this environment.')).toBeInTheDocument();
	});

	test('binds the negate checkbox', async () => {
		const { props, screen } = await setup([{ attribute: 'a', op: 'in', values: [] }]);

		await screen.getByRole('checkbox', { name: 'Not' }).click();

		expect(props.conditions[0].negate).toBe(true);
	});

	test('offers no add or remove buttons when disabled', async () => {
		const { screen } = await setup([{ attribute: 'a', op: 'in', values: [] }], null, true);

		await expect.element(screen.getByLabelText('Attribute')).toBeDisabled();
		await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
	});
});
