import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import { ErrorCode, resolveErrorMessage } from '#lib/errors.ts';
import Page from './+page.svelte';

const mocks = vi.hoisted(() => ({ goto: vi.fn(), invalidateAll: vi.fn(), apiRequest: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, invalidateAll: mocks.invalidateAll }));
vi.mock('#lib/client/api.ts', () => ({ apiRequest: mocks.apiRequest }));

type Props = ComponentProps<typeof Page>;
type Data = Props['data'];

function pageData(): Data {
	return {
		isAdmin: true,
		permissions: [],
		environments: [{ id: 'prod', name: 'Production' }],
		selectedEnvironmentId: 'prod',
		segmentKeys: [],
		flag: {
			environmentId: 'prod',
			key: 'new-checkout',
			type: 'boolean',
			enabled: true,
			revision: 14,
			variations: [
				{ id: 'on', value: true },
				{ id: 'off', value: false }
			],
			offVariation: 'off',
			rules: [],
			fallthrough: { variation: 'on' }
		}
	} as unknown as Data;
}

function renderPage(overrides: Partial<Data> = {}) {
	return render(Page, {
		data: { ...pageData(), ...overrides },
		params: { key: 'new-checkout' }
	} as Props);
}

const flagUrl = '/bff/flags/new-checkout?environmentId=prod';

function sentBody(call = 0) {
	return JSON.parse(mocks.apiRequest.mock.calls[call][1].body);
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.apiRequest.mockResolvedValue({ data: {} });
});

describe('flag detail page', () => {
	test('labels the Raft-derived number as a revision and explains it', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Revision', { exact: true })).toBeInTheDocument();
		await expect.element(screen.getByText('14', { exact: true })).toBeInTheDocument();
		await expect
			.element(
				screen.getByText('Changes whenever this flag is saved. Useful when reporting an issue.')
			)
			.toBeInTheDocument();
		await expect.element(screen.getByText('Version', { exact: true })).not.toBeInTheDocument();
	});

	test('shows an inline error when the evaluate attributes are not JSON', async () => {
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Targeting key'), 'user-1');
		await userEvent.fill(screen.getByLabelText('Attributes (JSON object)'), '{not json');
		await userEvent.click(screen.getByRole('button', { name: 'Evaluate' }));

		await expect
			.element(screen.getByText('The attributes must be a valid JSON object.'))
			.toBeInTheDocument();
	});

	test('names the selected environment', async () => {
		const screen = await renderPage();

		await expect.element(screen.getByText('Environment: Production')).toBeInTheDocument();
	});

	test('saves the edited definition with the loaded revision', async () => {
		const screen = await renderPage();

		await screen.getByRole('checkbox', { name: 'Enabled' }).click();
		await screen.getByRole('combobox', { name: /^Off variation/ }).selectOptions('on');
		await screen.getByRole('button', { name: 'Add rule' }).click();
		await screen.getByRole('button', { name: 'Save changes' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe(flagUrl);
		expect(mocks.apiRequest.mock.calls[0][1].method).toBe('PUT');
		expect(sentBody()).toEqual({
			key: 'new-checkout',
			type: 'boolean',
			revision: 14,
			enabled: false,
			variations: [
				{ id: 'on', value: true },
				{ id: 'off', value: false }
			],
			offVariation: 'on',
			rules: [{ id: 'rule-1', match: 'all', conditions: [], serve: { variation: 'on' } }],
			fallthrough: { variation: 'on' }
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	test('refuses a variation value that does not fit the type', async () => {
		const data = pageData();
		const screen = await renderPage({
			flag: {
				...data.flag,
				type: 'integer',
				variations: [{ id: 'small', value: 1 }],
				offVariation: 'small',
				fallthrough: { variation: 'small' }
			}
		} as Partial<Data>);

		await userEvent.clear(screen.getByLabelText('Variation value'));
		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText("A variation's value isn't valid for this flag type."))
			.toBeInTheDocument();
		expect(mocks.apiRequest).not.toHaveBeenCalled();
	});

	test('shows a save error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'stale', code: ErrorCode.NotFoundFlag });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.NotFoundFlag)))
			.toBeInTheDocument();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	test('is read-only without flags:update or flags:delete', async () => {
		const screen = await renderPage({
			isAdmin: false,
			permissions: ['flags:read']
		} as Partial<Data>);

		await expect.element(screen.getByRole('checkbox', { name: 'Enabled' })).toBeDisabled();
		await expect
			.element(screen.getByRole('button', { name: 'Save changes' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByText('Emergency kill switch')).not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Evaluate' })).toBeInTheDocument();
	});

	test('shows the evaluation result', async () => {
		mocks.apiRequest.mockResolvedValue({
			data: { value: true, variationId: 'on', reason: 'TARGETING_MATCH', ruleId: 'beta' }
		});
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Targeting key'), 'user-1');
		await userEvent.fill(screen.getByLabelText('Attributes (JSON object)'), '{"plan":"pro"}');
		await screen.getByRole('button', { name: 'Evaluate' }).click();

		expect(mocks.apiRequest.mock.calls[0][0]).toBe(
			'/bff/flags/new-checkout/evaluate?environmentId=prod'
		);
		expect(sentBody()).toEqual({ targetingKey: 'user-1', attributes: { plan: 'pro' } });
		const values = screen.getByRole('definition');
		await expect.element(values.nth(0)).toHaveTextContent('true');
		await expect.element(values.nth(1)).toHaveTextContent('on');
		await expect.element(values.nth(2)).toHaveTextContent('TARGETING_MATCH (beta)');
	});

	test('shows an error kind and a missing variation in the evaluation result', async () => {
		mocks.apiRequest.mockResolvedValue({
			data: { value: null, reason: 'ERROR', errorKind: 'TYPE_MISMATCH' }
		});
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Targeting key'), 'user-1');
		await userEvent.clear(screen.getByLabelText('Attributes (JSON object)'));
		await screen.getByRole('button', { name: 'Evaluate' }).click();

		expect(sentBody()).toEqual({ targetingKey: 'user-1', attributes: {} });
		const values = screen.getByRole('definition');
		await expect.element(values.nth(1)).toHaveTextContent('—');
		await expect.element(values.nth(2)).toHaveTextContent('ERROR — TYPE_MISMATCH');
	});

	test('shows an evaluate error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'gone', code: ErrorCode.NotFoundFlag });
		const screen = await renderPage();

		await userEvent.fill(screen.getByLabelText('Targeting key'), 'user-1');
		await screen.getByRole('button', { name: 'Evaluate' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.NotFoundFlag)))
			.toBeInTheDocument();
	});

	test('force-disables after confirming', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Force disable' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Force disable' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith(
			'/bff/flags/new-checkout/force-disable?environmentId=prod',
			{ method: 'POST' }
		);
		await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
	});

	test('shows a force-disable error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'nope', code: ErrorCode.AuthForbidden });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Force disable' }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Force disable' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.AuthForbidden)))
			.toBeInTheDocument();
	});

	test('hides the kill switch while the flag is off', async () => {
		const data = pageData();
		const screen = await renderPage({ flag: { ...data.flag, enabled: false } } as Partial<Data>);

		await expect.element(screen.getByText('Emergency kill switch')).not.toBeInTheDocument();
	});

	test('deletes after confirming and returns to the dashboard', async () => {
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete', exact: true }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		expect(mocks.apiRequest).toHaveBeenCalledWith(flagUrl, { method: 'DELETE' });
		await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith('/dashboard'));
	});

	test('shows a delete error', async () => {
		mocks.apiRequest.mockResolvedValue({ error: 'nope', code: ErrorCode.AuthForbidden });
		const screen = await renderPage();

		await screen.getByRole('button', { name: 'Delete', exact: true }).click();
		await screen.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

		await expect
			.element(screen.getByText(resolveErrorMessage(ErrorCode.AuthForbidden)))
			.toBeInTheDocument();
		expect(mocks.goto).not.toHaveBeenCalled();
	});
});
