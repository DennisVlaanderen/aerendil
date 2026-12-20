import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ConfirmModal from './ConfirmModal.svelte';

const baseProps = {
	title: 'Delete group?',
	description: 'This will permanently delete the group.',
	confirmLabel: 'Delete',
	cancelLabel: 'Cancel'
};

type ConfirmModalProps = Partial<typeof baseProps> & {
	onconfirm?: () => void;
	oncancel?: () => void;
	variant?: 'danger' | 'default';
};

async function renderOpen(props: ConfirmModalProps = {}) {
	const screen = await render(ConfirmModal, { ...baseProps, onconfirm: vi.fn(), ...props });
	screen.component.show();
	return screen;
}

describe('ConfirmModal', () => {
	test('is not visible until show() is called', async () => {
		const screen = await render(ConfirmModal, { ...baseProps, onconfirm: vi.fn() });

		await expect.element(screen.getByText('Delete group?')).not.toBeVisible();
	});

	test('shows the dialog when show() is called via the component instance', async () => {
		const screen = await renderOpen();

		await expect.element(screen.getByText('Delete group?')).toBeVisible();
		await expect.element(screen.getByText('This will permanently delete the group.')).toBeVisible();
	});

	test('names the dialog after its title and describes it with its description', async () => {
		const screen = await renderOpen();

		const dialog = screen.getByRole('dialog', { name: 'Delete group?' });
		await expect.element(dialog).toBeVisible();
		await expect
			.element(dialog)
			.toHaveAccessibleDescription('This will permanently delete the group.');
	});

	test('has no accessible description when no description is given', async () => {
		const screen = await renderOpen({ description: undefined });

		const dialog = screen.getByRole('dialog', { name: 'Delete group?' });
		await expect.element(dialog).toBeVisible();
		await expect.element(dialog).not.toHaveAttribute('aria-describedby');
		await expect.element(dialog).toHaveAccessibleDescription('');
	});

	test('calls onconfirm and closes when the confirm button is clicked', async () => {
		const onconfirm = vi.fn();
		const screen = await renderOpen({ onconfirm });

		await screen.getByRole('button', { name: 'Delete' }).click();

		expect(onconfirm).toHaveBeenCalledOnce();
		await expect.element(screen.getByText('Delete group?')).not.toBeVisible();
	});

	test('calls oncancel and closes when the cancel button is clicked, without confirming', async () => {
		const onconfirm = vi.fn();
		const oncancel = vi.fn();
		const screen = await renderOpen({ onconfirm, oncancel });

		await screen.getByRole('button', { name: 'Cancel' }).click();

		expect(oncancel).toHaveBeenCalledOnce();
		expect(onconfirm).not.toHaveBeenCalled();
		await expect.element(screen.getByText('Delete group?')).not.toBeVisible();
	});

	test('styles the confirm button as dangerous for the danger variant', async () => {
		const screen = await renderOpen({ variant: 'danger' });

		await expect.element(screen.getByRole('button', { name: 'Delete' })).toHaveClass('bg-danger');
	});
});
