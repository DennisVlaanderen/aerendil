import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import LocaleSwitcher from './LocaleSwitcher.svelte';

// The real setLocale navigates to the localized URL, which would reload the
// test page.
const mocks = vi.hoisted(() => ({ setLocale: vi.fn() }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/paraglide/runtime.js')>()),
	setLocale: mocks.setLocale
}));

beforeEach(() => {
	mocks.setLocale.mockReset();
});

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

describe('LocaleSwitcher menu', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('lists the languages with the current one selected', async () => {
		const screen = await render(LocaleSwitcher);
		const trigger = screen.getByRole('button', { name: 'Language: English' });

		await trigger.click();

		await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect
			.element(screen.getByRole('option', { name: 'English' }))
			.toHaveAttribute('aria-selected', 'true');
		await expect
			.element(screen.getByRole('option', { name: 'Nederlands' }))
			.toHaveAttribute('aria-selected', 'false');
	});

	test('switches to the chosen language and closes', async () => {
		const screen = await render(LocaleSwitcher);

		await screen.getByRole('button', { name: 'Language: English' }).click();
		await screen.getByRole('option', { name: 'Nederlands' }).click();

		expect(mocks.setLocale).toHaveBeenCalledWith('nl-nl');
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
	});

	test('closes on Escape and on a click outside', async () => {
		const screen = await render(LocaleSwitcher);
		const trigger = screen.getByRole('button', { name: 'Language: English' });

		await trigger.click();
		await userEvent.keyboard('{Escape}');
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();

		await trigger.click();
		document.body.click();
		await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
		expect(mocks.setLocale).not.toHaveBeenCalled();
	});

	test('opens upward when there is no room below', async () => {
		const screen = await render(LocaleSwitcher);
		const trigger = screen.getByRole('button', { name: 'Language: English' });
		const container = trigger.element().parentElement!;
		vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(
			new DOMRect(0, window.innerHeight - 40, 100, 40)
		);

		await trigger.click();

		await expect.element(screen.getByRole('listbox')).toHaveClass('bottom-[calc(100%+0.4rem)]');
	});

	test('opens downward when there is room below', async () => {
		const screen = await render(LocaleSwitcher);

		await screen.getByRole('button', { name: 'Language: English' }).click();

		await expect.element(screen.getByRole('listbox')).toHaveClass('top-[calc(100%+0.4rem)]');
	});
});
