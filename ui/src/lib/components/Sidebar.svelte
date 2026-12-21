<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { localizedResolve } from '#lib/localizedResolve.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ProfileMenu from './ProfileMenu.svelte';
	import type { FlagDefinition } from '#lib/flags.ts';
	import { hasPermission } from '#lib/permissions.ts';

	let {
		flags,
		username,
		isAdmin,
		permissions
	}: {
		flags: Pick<FlagDefinition, 'key' | 'enabled'>[];
		username: string;
		isAdmin: boolean;
		permissions: string[];
	} = $props();

	const COLLAPSED_STORAGE_KEY = 'aerendil-sidebar-collapsed';

	let collapsed = $state(false);

	// Read after mount rather than in the $state initialiser: the server
	// always renders the sidebar expanded, and hydration wouldn't patch the
	// width class if the first client render disagreed with it.
	onMount(() => {
		try {
			collapsed = localStorage.getItem(COLLAPSED_STORAGE_KEY) === 'true';
		} catch {
			// Storage blocked (privacy mode, sandboxed iframe): stay expanded.
		}
	});

	function toggleCollapsed() {
		collapsed = !collapsed;
		try {
			localStorage.setItem(COLLAPSED_STORAGE_KEY, String(collapsed));
		} catch {
			// Storage blocked: the choice just isn't remembered.
		}
	}
	let userManagementOpen = $state(false);
	let userManagementContainer: HTMLDivElement | undefined = $state();
	let applicationSettingsOpen = $state(false);
	let applicationSettingsContainer: HTMLDivElement | undefined = $state();

	const canSeeUsers = $derived(hasPermission({ isAdmin, permissions }, 'users:read'));
	const canSeeGroups = $derived(hasPermission({ isAdmin, permissions }, 'groups:read'));
	const canSeeUserManagement = $derived(canSeeUsers || canSeeGroups);
	const canSeeAuditLog = $derived(hasPermission({ isAdmin, permissions }, 'audits:read'));
	// Admin-only, matching the backend's requireAdmin on /api/cluster/status.
	const canSeeCluster = $derived(isAdmin);
	const canSeeSegments = $derived(hasPermission({ isAdmin, permissions }, 'segments:read'));
	const canCreateFlags = $derived(hasPermission({ isAdmin, permissions }, 'flags:write'));
	const canSeeEnvironments = $derived(hasPermission({ isAdmin, permissions }, 'environments:read'));
	// Application credentials are an "Application Settings" concept (they
	// configure how an application authenticates to Aerendil, the same way
	// environments configure how flags are scoped), not a User Management
	// one -- grouped here alongside Environments rather than next to
	// Users/Groups.
	const canSeeApplicationCredentials = $derived(
		hasPermission({ isAdmin, permissions }, 'applicationCredentials:read')
	);
	const canSeeApplicationSettings = $derived(canSeeEnvironments || canSeeApplicationCredentials);

	// firstVisiblePath picks a dropdown's default link target: the first
	// entry whose guard is true, falling back to the first entry so the
	// link always resolves to something even if called before any guard is
	// known -- adding a new item to a dropdown is "add one more [guard,
	// path] pair" instead of growing a nested ternary.
	function firstVisiblePath(...entries: [boolean, string][]): string {
		return entries.find(([visible]) => visible)?.[1] ?? entries[0][1];
	}
	const userManagementDefaultPath = $derived(
		firstVisiblePath([canSeeUsers, '/dashboard/users'], [canSeeGroups, '/dashboard/groups'])
	);
	const applicationSettingsDefaultPath = $derived(
		firstVisiblePath(
			[canSeeEnvironments, '/dashboard/settings/environments'],
			[canSeeApplicationCredentials, '/dashboard/application-credentials']
		)
	);

	function isActive(pathname: string) {
		return page.url.pathname === pathname;
	}

	function activeClass(active: boolean) {
		return active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground';
	}

	function handleClickOutsideDropdowns(event: MouseEvent) {
		if (
			userManagementOpen &&
			userManagementContainer &&
			!userManagementContainer.contains(event.target as Node)
		) {
			userManagementOpen = false;
		}
		if (
			applicationSettingsOpen &&
			applicationSettingsContainer &&
			!applicationSettingsContainer.contains(event.target as Node)
		) {
			applicationSettingsOpen = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			userManagementOpen = false;
			applicationSettingsOpen = false;
		}
	}
</script>

<svelte:window onclick={handleClickOutsideDropdowns} onkeydown={handleKeydown} />

{#snippet navLabel(label: string)}
	<!-- Kept in the DOM when collapsed so the link keeps its accessible name -->
	<span class={collapsed ? 'sr-only' : ''}>{label}</span>
{/snippet}

{#snippet navLink(path: string, icon: string, label: string, active: boolean)}
	<a
		class="flex items-center gap-3 truncate rounded-lg px-2.5 py-2.25 text-[13.5px] font-medium no-underline hover:bg-surface-muted {activeClass(
			active
		)}"
		href={localizedResolve(path)}
		title={collapsed ? label : undefined}
	>
		<span class="flex w-4.5 shrink-0 justify-center" aria-hidden="true">
			<span class="{icon} size-4.5"></span>
		</span>
		{@render navLabel(label)}
	</a>
{/snippet}

{#snippet subNavLink(path: string, label: string)}
	<a
		class="flex items-center gap-2.5 truncate rounded-md px-2.5 py-1.75 text-[13px] font-medium no-underline hover:bg-surface-muted {activeClass(
			isActive(path)
		)}"
		href={localizedResolve(path)}
	>
		{label}
	</a>
{/snippet}

<aside
	class="flex h-full shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 {collapsed
		? 'w-18'
		: 'w-62.5'}"
>
	<div class="flex h-16 items-center gap-2.5 border-b border-border px-4.5 py-5">
		{#if collapsed}
			<img src="/favicon.svg" width="26" height="26" class="shrink-0" alt="Aerendil" />
		{:else}
			<!-- An <img> can't see the .dark class, so render both variants -->
			<img src="/aerendil-logo.svg" class="h-7 w-auto dark:hidden" alt="Aerendil" />
			<img src="/aerendil-logo-dark.svg" class="hidden h-7 w-auto dark:block" alt="Aerendil" />
		{/if}
	</div>

	<nav class="flex flex-1 flex-col gap-1 overflow-y-auto p-2.5">
		{@render navLink(
			'/dashboard',
			'icon-[lucide--layout-dashboard]',
			m.nav_dashboard(),
			isActive('/dashboard')
		)}

		{#if canSeeUserManagement}
			<div bind:this={userManagementContainer}>
				<div
					class="flex items-center gap-1 rounded-lg hover:bg-surface-muted {activeClass(
						isActive('/dashboard/users') || isActive('/dashboard/groups')
					)}"
				>
					<a
						class="flex flex-1 items-center gap-3 truncate px-2.5 py-2.25 text-[13.5px] font-medium no-underline"
						href={localizedResolve(userManagementDefaultPath)}
						title={collapsed ? m.nav_user_management() : undefined}
					>
						<span class="flex w-4.5 shrink-0 justify-center" aria-hidden="true">
							<span class="icon-[lucide--users] size-4.5"></span>
						</span>
						{@render navLabel(m.nav_user_management())}
					</a>
					{#if !collapsed}
						<button
							type="button"
							class="flex shrink-0 cursor-pointer items-center justify-center px-2.5 py-2.25"
							aria-haspopup="true"
							aria-expanded={userManagementOpen}
							aria-label={m.nav_user_management_toggle()}
							onclick={() => (userManagementOpen = !userManagementOpen)}
						>
							<span
								class="icon-[lucide--chevron-down] size-3.5 transition-transform duration-150 {userManagementOpen
									? 'rotate-180'
									: ''}"
								aria-hidden="true"
							></span>
						</button>
					{/if}
				</div>

				{#if userManagementOpen && !collapsed}
					<div class="mt-0.5 ml-7.5 flex flex-col gap-0.5 border-l border-border pl-2.5">
						{#if canSeeUsers}
							{@render subNavLink('/dashboard/users', m.nav_users())}
						{/if}
						{#if canSeeGroups}
							{@render subNavLink('/dashboard/groups', m.nav_groups())}
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		{#if canSeeApplicationSettings}
			<div bind:this={applicationSettingsContainer}>
				<div
					class="flex items-center gap-1 rounded-lg hover:bg-surface-muted {activeClass(
						isActive('/dashboard/settings/environments') ||
							isActive('/dashboard/application-credentials')
					)}"
				>
					<a
						class="flex flex-1 items-center gap-3 truncate px-2.5 py-2.25 text-[13.5px] font-medium no-underline"
						href={localizedResolve(applicationSettingsDefaultPath)}
						title={collapsed ? m.nav_application_settings() : undefined}
					>
						<span class="flex w-4.5 shrink-0 justify-center" aria-hidden="true">
							<span class="icon-[lucide--settings] size-4.5"></span>
						</span>
						{@render navLabel(m.nav_application_settings())}
					</a>
					{#if !collapsed}
						<button
							type="button"
							class="flex shrink-0 cursor-pointer items-center justify-center px-2.5 py-2.25"
							aria-haspopup="true"
							aria-expanded={applicationSettingsOpen}
							aria-label={m.nav_application_settings_toggle()}
							onclick={() => (applicationSettingsOpen = !applicationSettingsOpen)}
						>
							<span
								class="icon-[lucide--chevron-down] size-3.5 transition-transform duration-150 {applicationSettingsOpen
									? 'rotate-180'
									: ''}"
								aria-hidden="true"
							></span>
						</button>
					{/if}
				</div>

				{#if applicationSettingsOpen && !collapsed}
					<div class="mt-0.5 ml-7.5 flex flex-col gap-0.5 border-l border-border pl-2.5">
						{#if canSeeEnvironments}
							{@render subNavLink('/dashboard/settings/environments', m.nav_environments())}
						{/if}
						{#if canSeeApplicationCredentials}
							{@render subNavLink(
								'/dashboard/application-credentials',
								m.nav_application_credentials()
							)}
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		{#if canSeeSegments}
			{@render navLink(
				'/dashboard/segments',
				'icon-[lucide--users-round]',
				m.nav_segments(),
				page.url.pathname.includes('/dashboard/segments')
			)}
		{/if}

		{#if canSeeAuditLog}
			{@render navLink(
				'/dashboard/audit-log',
				'icon-[lucide--history]',
				m.nav_audit_log(),
				isActive('/dashboard/audit-log')
			)}
		{/if}

		{#if canSeeCluster}
			{@render navLink(
				'/dashboard/cluster',
				'icon-[lucide--server]',
				m.nav_cluster(),
				isActive('/dashboard/cluster')
			)}
		{/if}

		{#if !collapsed}
			<div class="mt-3 mb-0.5 flex items-center justify-between gap-1.5 px-2.5">
				<p
					class="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
				>
					<span class="icon-[lucide--flag] size-3.5" aria-hidden="true"></span>
					{m.nav_flags()}
				</p>
				{#if canCreateFlags}
					<a
						class="flex size-4.5 shrink-0 items-center justify-center rounded text-muted-foreground no-underline hover:bg-surface-muted hover:text-primary"
						href={localizedResolve('/dashboard/flags/new')}
						aria-label={m.nav_new_flag()}
					>
						<span class="icon-[lucide--plus] size-3.5" aria-hidden="true"></span>
					</a>
				{/if}
			</div>
		{/if}

		{#if flags.length === 0 && !collapsed}
			<p class="px-2.5 text-sm text-muted-foreground">{m.nav_no_flags()}</p>
		{:else}
			{#each flags as flag (flag.key)}
				{@const path = `/dashboard/flags/${flag.key}`}
				{@render navLink(
					path,
					flag.enabled
						? 'icon-[lucide--toggle-right] text-success'
						: 'icon-[lucide--toggle-left] text-muted-foreground',
					flag.key,
					isActive(path)
				)}
			{/each}
		{/if}
	</nav>

	<ProfileMenu {username} {isAdmin} {collapsed} />

	<button
		type="button"
		class="flex h-10 cursor-pointer items-center gap-2 border-t border-border px-4 py-3 text-muted-foreground"
		onclick={toggleCollapsed}
		aria-label={collapsed ? m.sidebar_expand() : m.sidebar_collapse()}
	>
		<span
			class="{collapsed
				? 'icon-[lucide--panel-left-open]'
				: 'icon-[lucide--panel-left-close]'} size-3.5 shrink-0"
			aria-hidden="true"
		></span>
		{#if !collapsed}<span class="h-4 overflow-hidden text-xs">{m.sidebar_collapse()}</span>{/if}
	</button>
</aside>
