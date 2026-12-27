import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { formatTimestamp } from '#lib/formatDate.ts';
import AuditLogPage from './+page.svelte';

const appState = vi.hoisted(() => ({
	page: { url: new URL('http://localhost/dashboard/audit-log') },
	navigating: { to: null as { url: URL } | null }
}));
vi.mock('$app/state', () => appState);

afterEach(() => {
	appState.page.url = new URL('http://localhost/dashboard/audit-log');
	appState.navigating.to = null;
});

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

type Data = {
	entries?: Record<string, unknown>[];
	page?: Record<string, unknown>;
	cursor?: string;
};

function renderPage({
	entries = [entry],
	page = { limit: 25, total: 1, start: 1, end: 1 },
	cursor = ''
}: Data = {}) {
	return render(AuditLogPage, {
		data: {
			entries,
			page,
			filter: {
				targetType: '',
				targetId: '',
				actorId: '',
				from: '',
				to: '',
				limit: 25,
				cursor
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

describe('audit log entries', () => {
	test('says so when there are no entries, without a pager', async () => {
		const screen = await renderPage({
			entries: [],
			page: { limit: 25, total: 0, start: 0, end: 0 }
		});

		await expect.element(screen.getByText('No audit entries yet.')).toBeInTheDocument();
		await expect.element(screen.getByRole('navigation')).not.toBeInTheDocument();
	});

	test('marks an application actor and a failed request', async () => {
		const screen = await renderPage({
			entries: [
				{
					...entry,
					actorType: 'applicationCredential',
					success: false,
					statusCode: 403,
					targetId: undefined
				}
			]
		});

		const row = screen.getByRole('row').nth(1);
		await expect.element(row).toMatchTextContent('Application');
		await expect.element(row.getByText('403')).toHaveClass('text-danger');
		await expect.element(row.getByRole('cell').nth(4)).toHaveTextContent('flag');
	});

	test('expands to the error and a non-JSON before value', async () => {
		const screen = await renderPage({
			entries: [{ ...entry, error: 'flag not found', before: 'raw snapshot', after: undefined }]
		});

		await screen.getByRole('button', { name: /^Details for/ }).click();

		const details = screen.getByRole('row').nth(2);
		await expect.element(details).toMatchTextContent(/Error\s*flag not found/);
		await expect.element(details).toMatchTextContent(/Before\s*raw snapshot/);
		await expect.element(details).not.toMatchTextContent('After');
	});
});

describe('audit log pager', () => {
	test('shows the range and page, with only Next enabled on the newest page', async () => {
		appState.page.url = new URL('http://localhost/dashboard/audit-log?actorId=admin&limit=25');
		const screen = await renderPage({
			page: { limit: 25, total: 60, start: 1, end: 25, nextCursor: '25' }
		});

		await expect.element(screen.getByText('Rows 1–25 of 60 · Page 1 of 3')).toBeInTheDocument();
		await expect
			.element(screen.getByRole('link', { name: 'Next' }))
			.toHaveAttribute('href', '/dashboard/audit-log?actorId=admin&limit=25&cursor=25');
		await expect.element(screen.getByRole('link', { name: 'Newest' })).not.toBeInTheDocument();
		await expect.element(screen.getByText('Previous')).toHaveAttribute('aria-disabled', 'true');
	});

	test('links back to the newest page and the previous one', async () => {
		appState.page.url = new URL('http://localhost/dashboard/audit-log?cursor=50');
		const screen = await renderPage({
			page: { limit: 25, total: 60, start: 51, end: 60, prevCursor: '25' },
			cursor: '50'
		});

		await expect.element(screen.getByText('Rows 51–60 of 60 · Page 3 of 3')).toBeInTheDocument();
		await expect
			.element(screen.getByRole('link', { name: 'Newest' }))
			.toHaveAttribute('href', '/dashboard/audit-log');
		await expect
			.element(screen.getByRole('link', { name: 'Previous' }))
			.toHaveAttribute('href', '/dashboard/audit-log?cursor=25');
		await expect.element(screen.getByText('Next')).toHaveAttribute('aria-disabled', 'true');
	});

	test('hides the range when the cursor points past the last entry', async () => {
		const screen = await renderPage({
			entries: [],
			page: { limit: 25, total: 3, start: 0, end: 0 },
			cursor: '25'
		});

		await expect.element(screen.getByText(/^Rows/)).not.toBeInTheDocument();
		await expect.element(screen.getByRole('link', { name: 'Newest' })).toBeInTheDocument();
	});
});

describe('audit log loading state', () => {
	test('disables the filter and marks the table busy while this page loads', async () => {
		appState.navigating.to = { url: new URL('http://localhost/dashboard/audit-log?limit=50') };
		const screen = await renderPage();

		await expect.element(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
		expect(screen.container.querySelector('[aria-busy="true"]')).not.toBeNull();
	});

	test('is not busy while navigating elsewhere', async () => {
		appState.navigating.to = { url: new URL('http://localhost/dashboard/users') };
		const screen = await renderPage();

		await expect.element(screen.getByRole('button', { name: 'Filter' })).toBeEnabled();
	});
});
