import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import LocaleSwitcher from './LocaleSwitcher.svelte';

describe('LocaleSwitcher accessible name', () => {
	test('includes the current language', async () => {
		const screen = await render(LocaleSwitcher);

		await expect
			.element(screen.getByRole('button', { name: 'Language: English' }))
			.toBeInTheDocument();
	});

	test('includes the current language in compact mode, where only the flag shows', async () => {
		const screen = await render(LocaleSwitcher, { compact: true });

		await expect.element(screen.getByRole('button', { name: /English/ })).toBeInTheDocument();
		await expect.element(screen.getByText('English')).not.toBeInTheDocument();
	});
});
