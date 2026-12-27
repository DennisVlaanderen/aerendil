import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import Page from './+page.svelte';

type Props = ComponentProps<typeof Page>;

const healthy = {
	leaderId: 'node-1',
	leaderAddress: '10.0.0.1:9100',
	commitIndex: 42,
	lastLogIndex: 43,
	term: 3,
	nodes: [
		{ id: 'node-1', address: '10.0.0.1:9100', suffrage: 'Voter', leader: true, lag: null },
		{ id: 'node-2', address: '10.0.0.2:9100', suffrage: 'Nonvoter', leader: false, lag: null }
	]
};

function renderPage(status: unknown) {
	return render(Page, { data: { status }, params: {} } as unknown as Props);
}

describe('cluster status page', () => {
	test('says so when the status could not be loaded', async () => {
		const screen = await renderPage(null);

		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Could not load the cluster status.');
	});

	test('shows the leader, term and log indexes', async () => {
		const screen = await renderPage(healthy);

		const values = screen.getByRole('definition');
		await expect.element(values.nth(0)).toHaveTextContent('node-1');
		await expect.element(values.nth(1)).toHaveTextContent('3');
		await expect.element(values.nth(2)).toHaveTextContent('42');
		await expect.element(values.nth(3)).toHaveTextContent('43');
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});

	test('lists each node with its role', async () => {
		const screen = await renderPage(healthy);

		await expect
			.element(screen.getByRole('row', { name: /node-1/ }))
			.toMatchTextContent(/node-1\s*10\.0\.0\.1:9100\s*Voter\s*Leader/);
		await expect
			.element(screen.getByRole('row', { name: /node-2/ }))
			.toMatchTextContent(/node-2\s*10\.0\.0\.2:9100\s*Nonvoter\s*Follower/);
	});

	test('warns that there is no quorum when no leader is elected', async () => {
		const screen = await renderPage({
			...healthy,
			leaderId: '',
			nodes: healthy.nodes.map((node) => ({ ...node, leader: false }))
		});

		await expect.element(screen.getByRole('alert')).toMatchTextContent('Cluster has no quorum');
		await expect.element(screen.getByRole('definition').nth(0)).toHaveTextContent('—');
	});
});
