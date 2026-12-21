<script lang="ts">
	import { page } from '$app/state';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import Header from '#lib/components/Header.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import { toast } from '#lib/toast.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	$effect(() => {
		if (page.data.flashReason === 'route-not-found') {
			toast.show(m.toast_route_not_found());
		}
	});
</script>

<!-- First focusable element: lets keyboard users jump past the sidebar (WCAG 2.4.1). -->
<a
	href="#content"
	class="sr-only rounded-lg bg-primary font-semibold text-primary-foreground no-underline hover:bg-primary-hover focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2.5"
>
	{m.skip_to_content()}
</a>

<div class="flex h-screen overflow-hidden bg-background">
	<Sidebar
		flags={data.flags}
		username={data.username}
		isAdmin={data.isAdmin}
		permissions={data.permissions}
	/>
	<div class="flex min-w-0 flex-1 flex-col">
		<Header environments={data.environments} selectedEnvironmentId={data.selectedEnvironmentId} />
		<main
			id="content"
			tabindex="-1"
			class="relative min-w-0 flex-1 overflow-y-auto focus:outline-none"
		>
			{@render children()}
		</main>
	</div>
</div>

<Toast />
