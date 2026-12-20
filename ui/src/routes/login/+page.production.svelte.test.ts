import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import LoginPage from './+page.svelte';

vi.mock('$app/env', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env')>()),
	dev: false
}));

test('hides the demo credentials outside development', async () => {
	const screen = await render(LoginPage);

	await expect.element(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
	await expect.element(screen.getByText('Demo credentials:')).not.toBeInTheDocument();
	await expect.element(screen.getByText('Admin: admin / admin123')).not.toBeInTheDocument();
});
