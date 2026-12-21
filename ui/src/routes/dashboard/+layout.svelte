<script lang="ts">
	import { page } from '$app/state';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import Header from '#lib/components/Header.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import { toast } from '#lib/toast.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let sidebarContainer: HTMLDivElement | undefined = $state();

	$effect(() => {
		if (page.data.flashReason === 'route-not-found') {
			toast.show(m.toast_route_not_found());
		}
	});

	// event.code, not event.key: on macOS Option+N types a dead key instead of "n".
	function handleKeydown(event: KeyboardEvent) {
		if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		if (event.code !== 'KeyN') return;
		const firstLink = sidebarContainer?.querySelector<HTMLElement>('nav a, nav button');
		if (!firstLink) return;
		event.preventDefault();
		firstLink.focus();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- The content column comes first in the DOM so Tab reaches the page before
     the sidebar; order-first keeps the sidebar on the left visually. -->
<div class="flex h-screen overflow-hidden bg-background">
	<div class="flex min-w-0 flex-1 flex-col">
		<Header environments={data.environments} selectedEnvironmentId={data.selectedEnvironmentId} />
		<main class="relative min-w-0 flex-1 overflow-y-auto">
			{@render children()}
		</main>
	</div>
	<div class="order-first flex shrink-0" bind:this={sidebarContainer}>
		<Sidebar
			flags={data.flags}
			username={data.username}
			isAdmin={data.isAdmin}
			permissions={data.permissions}
		/>
	</div>
</div>

<Toast />
