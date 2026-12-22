import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { FlagType } from '#lib/flags.ts';
import VariationsEditor from './VariationsEditor.svelte';

type Variation = { id: string; text: string; saved?: boolean };

async function setup(variations: Variation[], type: FlagType, disabled = false) {
	const props = $state({ variations, type, disabled });
	return { props, screen: await render(VariationsEditor, props) };
}

describe('VariationsEditor', () => {
	test('adds a variation with the next free id', async () => {
		const { props, screen } = await setup([{ id: 'variation-2', text: 'x' }], 'string');

		await screen.getByRole('button', { name: 'Add variation' }).click();

		expect(props.variations[1]).toEqual({ id: 'variation-3', text: '' });
	});

	test('starts a new json variation as an empty object', async () => {
		const { props, screen } = await setup([{ id: 'a', text: '[]' }], 'json');

		await screen.getByRole('button', { name: 'Add variation' }).click();

		expect(props.variations[1].text).toBe('{}');
		await expect
			.element(screen.getByLabelText('Variation value').nth(1))
			.toHaveProperty('tagName', 'TEXTAREA');
	});

	test('removes a variation but never the last one', async () => {
		const { props, screen } = await setup(
			[
				{ id: 'a', text: '1' },
				{ id: 'b', text: '2' }
			],
			'integer'
		);

		await screen.getByRole('button', { name: 'Remove variation' }).nth(1).click();

		expect(props.variations).toEqual([{ id: 'a', text: '1' }]);
		await expect
			.element(screen.getByRole('button', { name: 'Remove variation' }))
			.not.toBeInTheDocument();
	});

	test('uses a number input for integer flags', async () => {
		const { screen } = await setup([{ id: 'a', text: '1' }], 'integer');

		await expect
			.element(screen.getByLabelText('Variation value'))
			.toHaveAttribute('type', 'number');
	});

	test('locks the id of a saved variation', async () => {
		const { screen } = await setup(
			[
				{ id: 'a', text: 'x', saved: true },
				{ id: 'b', text: 'y' }
			],
			'string'
		);

		await expect.element(screen.getByLabelText('Variation id').nth(0)).toBeDisabled();
		await expect.element(screen.getByLabelText('Variation id').nth(1)).toBeEnabled();
	});

	test('fixes the two boolean variations', async () => {
		const { screen } = await setup(
			[
				{ id: 'true', text: 'true' },
				{ id: 'false', text: 'false' }
			],
			'boolean'
		);

		await expect.element(screen.getByLabelText('Variation id').nth(0)).toBeDisabled();
		await expect.element(screen.getByLabelText('Variation value').nth(0)).toBeDisabled();
		await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
	});
});
