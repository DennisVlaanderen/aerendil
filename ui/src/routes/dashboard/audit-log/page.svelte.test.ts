import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { formatTimestamp } from '#lib/formatDate.ts';
import AuditLogPage from './+page.svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/dashboard/audit-log') },
	navigating: { to: null }
}));

const entry = {
	id: 7,
	timestamp: 1_700_000_000,
	actorId: 'admin',
	action: 'flag.set',
	targetType: 'flag',
	targetId: 'dark-mode',
	after: { enabled: true },
	success: true,
	statusCode: 200
};

function renderPage() {
	return render(AuditLogPage, {
		data: {
			entries: [entry],
			page: { limit: 25, total: 1, start: 1, end: 1 },
			filter: {
				targetType: '',
				targetId: '',
				actorId: '',
				from: '',
				to: '',
				limit: 25,
				cursor: ''
			},
			pageSizes: [10, 25, 50, 100]
		}
		// The route's full PageData (session, environments, ...) isn't needed here.
	} as never);
}

describe('audit log table semantics', () => {
	test('names the details column', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByRole('columnheader', { name: 'Details' })).toBeInTheDocument();
	});

	test('names each toggle after its row and points it at the expanded details row', async () => {
		const screen = await renderPage();
		const toggle = screen.getByRole('button', {
			name: `Details for flag.set at ${formatTimestamp(entry.timestamp)}`
		});

		await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect.element(toggle).not.toHaveAttribute('aria-controls');

		await toggle.click();

		await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect.element(toggle).toHaveAttribute('aria-controls', 'audit-details-7');
		const details = document.getElementById('audit-details-7');
		expect(details?.textContent).toContain('"enabled": true');

		await toggle.click();

		await expect.element(toggle).not.toHaveAttribute('aria-controls');
		expect(document.getElementById('audit-details-7')).toBeNull();
	});
});

describe('audit log target type filter', () => {
	test('offers every target type with a readable label', async () => {
		const screen = await renderPage();
		const select = screen.getByRole('combobox', { name: 'Target type' });

		const options = [...(select.element() as HTMLSelectElement).options].map((option) => [
			option.value,
			option.text
		]);
		expect(options).toEqual([
			['', '—'],
			['flag', 'Flag'],
			['segment', 'Segment'],
			['user', 'User'],
			['group', 'Group'],
			['environment', 'Environment'],
			['applicationCredential', 'Application credential']
		]);
	});

	test('submits the chosen target type as the targetType filter', async () => {
		const screen = await renderPage();
		const select = screen.getByRole('combobox', { name: 'Target type' });

		await select.selectOptions('Environment');

		const form = (select.element() as HTMLSelectElement).form!;
		expect(new FormData(form).get('targetType')).toBe('environment');
	});
});
