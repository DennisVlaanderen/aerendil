import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const mocks = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));

test('sends the visitor to the sign-in page', async () => {
	const screen = await render(Page);

	await expect.element(screen.getByText('Redirecting to the sign-in page…')).toBeInTheDocument();
	expect(mocks.goto).toHaveBeenCalledWith('/login');
});
