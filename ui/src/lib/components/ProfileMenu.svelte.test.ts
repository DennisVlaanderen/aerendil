import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import ProfileMenu from './ProfileMenu.svelte';

// The real setLocale navigates to the localized URL, which would reload the
// test page.
const mocks = vi.hoisted(() => ({ setLocale: vi.fn() }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/paraglide/runtime.js')>()),
	setLocale: mocks.setLocale
}));

const props = { username: 'alice.smith', isAdmin: true, collapsed: false };

beforeEach(() => {
	mocks.setLocale.mockReset();
});

async function openMenu(overrides: Partial<typeof props> = {}) {
	const screen = await render(ProfileMenu, { ...props, ...overrides });
	const trigger = screen.getByRole('button', { name: 'Account menu' });
	await trigger.click();
	return { screen, trigger };
}

describe('ProfileMenu', () => {
	test('shows the initials, name and role', async () => {
		const screen = await render(ProfileMenu, props);

		await expect.element(screen.getByText('AS')).toBeInTheDocument();
		await expect.element(screen.getByText('alice.smith')).toBeInTheDocument();
		await expect.element(screen.getByText('Administrator')).toBeInTheDocument();
	});

	test('shows only the initials when collapsed, and a member role otherwise', async () => {
		const collapsed = await render(ProfileMenu, { ...props, collapsed: true });
		await expect.element(collapsed.getByText('alice.smith')).not.toBeInTheDocument();
		collapsed.unmount();

		const member = await render(ProfileMenu, { ...props, isAdmin: false });
		await expect.element(member.getByText('Member')).toBeInTheDocument();
	});

	test('focuses the first item on open and moves with the arrow, Home and End keys', async () => {
		const { screen } = await openMenu();
		const items = screen.getByRole('menu').element().querySelectorAll('[role^="menuitem"]');
		const last = items[items.length - 1];

		await expect.element(screen.getByRole('menuitemradio', { name: 'English' })).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(screen.getByRole('menuitemradio', { name: 'Nederlands' })).toHaveFocus();
		await userEvent.keyboard('{End}');
		expect(document.activeElement).toBe(last);
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(screen.getByRole('menuitemradio', { name: 'English' })).toHaveFocus();
		await userEvent.keyboard('{ArrowUp}');
		expect(document.activeElement).toBe(last);
		await userEvent.keyboard('{Home}');
		await expect.element(screen.getByRole('menuitemradio', { name: 'English' })).toHaveFocus();
	});

	test('ignores other keys', async () => {
		const { screen } = await openMenu();

		await userEvent.keyboard('a');

		await expect.element(screen.getByRole('menuitemradio', { name: 'English' })).toHaveFocus();
	});

	test('switches the language and returns focus to the trigger', async () => {
		const { screen, trigger } = await openMenu();

		await screen.getByRole('menuitemradio', { name: 'Nederlands' }).click();

		expect(mocks.setLocale).toHaveBeenCalledWith('nl-nl');
		await expect.element(screen.getByRole('menu')).not.toBeInTheDocument();
		await expect.element(trigger).toHaveFocus();
	});

	test('closes on a click outside', async () => {
		const { screen } = await openMenu();

		document.body.click();

		await expect.element(screen.getByRole('menu')).not.toBeInTheDocument();
	});

	test('logs out with a POST to /logout', async () => {
		const { screen } = await openMenu();

		const form = screen.getByRole('menuitem', { name: 'Log out' }).element().closest('form');
		expect(form?.getAttribute('method')).toBe('POST');
		expect(form?.getAttribute('action')).toBe('/logout');
	});
});
