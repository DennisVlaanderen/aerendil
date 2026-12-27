import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { Serve } from '#lib/flags.ts';
import ServeEditor from './ServeEditor.svelte';

async function setup(serve: Serve, disabled = false) {
	const props = $state({ serve, variationIds: ['a', 'b', 'c'], disabled });
	return { props, screen: await render(ServeEditor, props) };
}

describe('ServeEditor', () => {
	test('serves the picked variation', async () => {
		const { props, screen } = await setup({ variation: 'a' });

		await screen.getByRole('combobox').selectOptions('c');

		expect(props.serve).toEqual({ variation: 'c' });
	});

	test('switching to a rollout splits the variations evenly', async () => {
		const { props, screen } = await setup({ variation: 'a' });

		await screen.getByRole('radio', { name: 'A percentage rollout' }).click();

		expect(props.serve).toEqual({
			rollout: {
				weights: [
					{ variation: 'a', weight: 33334 },
					{ variation: 'b', weight: 33333 },
					{ variation: 'c', weight: 33333 }
				]
			}
		});
		await expect
			.element(
				screen.getByText('Total: 100.000% (100000 of 100000 buckets). Must be exactly 100%.')
			)
			.toBeInTheDocument();
	});

	test('stores a percentage on the 100000 scale and flags a wrong total', async () => {
		const { props, screen } = await setup({
			rollout: {
				weights: [
					{ variation: 'a', weight: 50000 },
					{ variation: 'b', weight: 50000 }
				]
			}
		});

		const inputs = screen.getByRole('spinbutton');
		await userEvent.fill(inputs.nth(0), '12.5');
		await userEvent.tab();

		expect(props.serve.rollout?.weights).toEqual([
			{ variation: 'a', weight: 12500 },
			{ variation: 'b', weight: 50000 },
			{ variation: 'c', weight: 0 }
		]);
		const total = screen.getByText(/^Total: 62\.500%/);
		await expect.element(total).toHaveClass('text-danger');
	});

	test('treats a cleared percentage as zero', async () => {
		const { props, screen } = await setup({
			rollout: { weights: [{ variation: 'a', weight: 100000 }] }
		});

		await userEvent.clear(screen.getByRole('spinbutton').nth(0));
		await userEvent.tab();

		expect(props.serve.rollout?.weights[0]).toEqual({ variation: 'a', weight: 0 });
	});

	test('split evenly resets the weights', async () => {
		const { props, screen } = await setup({
			rollout: { weights: [{ variation: 'a', weight: 100000 }] }
		});

		await screen.getByRole('button', { name: 'Split evenly' }).click();

		expect(props.serve.rollout?.weights.map((w) => w.weight)).toEqual([33334, 33333, 33333]);
	});

	test('binds the bucket-by attribute', async () => {
		const { props, screen } = await setup({
			rollout: { weights: [{ variation: 'a', weight: 100000 }] }
		});

		await userEvent.fill(screen.getByLabelText('Bucket by'), 'accountId');

		expect(props.serve.rollout?.bucketBy).toBe('accountId');
	});

	test('switching back to a variation keeps the first rollout variation', async () => {
		const { props, screen } = await setup({
			rollout: {
				weights: [
					{ variation: 'b', weight: 60000 },
					{ variation: 'c', weight: 40000 }
				]
			}
		});

		await screen.getByRole('radio', { name: 'A variation' }).click();

		expect(props.serve).toEqual({ variation: 'b' });
	});

	test('switching back from an empty rollout serves the first variation', async () => {
		const { props, screen } = await setup({ rollout: { weights: [] } });

		await screen.getByRole('radio', { name: 'A variation' }).click();

		expect(props.serve).toEqual({ variation: 'a' });
	});

	test('hides split evenly when disabled', async () => {
		const { screen } = await setup({ rollout: { weights: [] } }, true);

		await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
		await expect.element(screen.getByRole('radio', { name: 'A variation' })).toBeDisabled();
	});
});
