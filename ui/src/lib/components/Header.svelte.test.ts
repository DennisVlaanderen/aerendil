import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Header from './Header.svelte';

const appState = vi.hoisted(() => ({
	page: { url: new URL('http://localhost/dashboard'), data: {} as Record<string, unknown> }
}));
vi.mock('$app/state', () => appState);
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn() }));

const props = {
	environments: [{ id: 'prd', name: 'Production', order: 0, color: '' }],
	selectedEnvironmentId: 'prd'
};

async function titleFor(pathname: string, data: Record<string, unknown> = {}) {
	appState.page.url = new URL(`http://localhost${pathname}`);
	appState.page.data = data;
	const screen = await render(Header, props);
	const title = screen.container.querySelector('header > div')?.textContent?.trim();
	screen.unmount();
	return title;
}

afterEach(() => {
	appState.page.url = new URL('http://localhost/dashboard');
	appState.page.data = {};
});

describe('Header title', () => {
	test.each([
		['/dashboard', {}, 'Dashboard'],
		['/dashboard/flags/new-checkout', { flag: { key: 'new-checkout' } }, 'new-checkout'],
		['/dashboard/flags/new', {}, 'Flags'],
		['/dashboard/users/u-1', { user: { username: 'alice' } }, 'alice'],
		['/dashboard/users/u-1', {}, 'Users'],
		['/dashboard/users', {}, 'Users'],
		['/dashboard/groups', {}, 'Groups'],
		['/dashboard/audit-log', {}, 'Audit Log']
	])('on %s with %o shows %s', async (pathname, data, expected) => {
		expect(await titleFor(pathname, data)).toBe(expected);
	});

	test('includes the environment switcher', async () => {
		const screen = await render(Header, props);

		await expect
			.element(screen.getByRole('button', { name: 'Selected environment: Production' }))
			.toBeInTheDocument();
	});
});
