<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { apiRequest } from '#lib/client/api.ts';
	import { resolveErrorMessage } from '#lib/errors.ts';
	import { toast } from '#lib/toast.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { resolveEnvironmentColor } from '#lib/environment-colors.ts';
	import type { EnvironmentSummary } from '#lib/server/environments.ts';

	let {
		environments,
		selectedEnvironmentId
	}: {
		environments: EnvironmentSummary[];
		selectedEnvironmentId: string | undefined;
	} = $props();

	let open = $state(false);
	let container: HTMLDivElement | undefined = $state();

	// Same custom button+listbox pattern as LocaleSwitcher.svelte -- a native
	// <select> can't be restyled consistently across browsers (especially
	// its open dropdown), so every other selector-style control in this app
	// already avoids it in favor of this pattern.
	const selected = $derived(environments.find((e) => e.id === selectedEnvironmentId));
	const selectedColor = $derived(resolveEnvironmentColor(selected?.color));
	// Keep option names aligned when only some environments have a colour.
	const anyColored = $derived(environments.some((e) => resolveEnvironmentColor(e.color)));

	function toggleOpen() {
		open = !open;
	}

	async function choose(environmentId: string) {
		open = false;
		if (environmentId === selectedEnvironmentId) return;

		const result = await apiRequest('/bff/selected-environment', {
			method: 'POST',
			body: JSON.stringify({ environmentId })
		});
		if (result.error) {
			toast.show(resolveErrorMessage(result.code));
			return;
		}
		await invalidateAll();
	}

	function handleClickOutside(event: MouseEvent) {
		if (open && container && !container.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			open = false;
		}
	}
</script>

<svelte:window onclick={handleClickOutside} onkeydown={handleKeydown} />

{#snippet colorDot(color: string | null)}
	<!-- Decorative: the name next to it carries the meaning. -->
	<span
		class="size-2.5 shrink-0 rounded-full"
		style:background-color={color ?? 'transparent'}
		data-environment-color={color ?? undefined}
		aria-hidden="true"
	></span>
{/snippet}

{#if environments.length > 0}
	<div class="relative flex" bind:this={container}>
		<button
			type="button"
			class="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2.25 text-[13.5px] font-medium whitespace-nowrap text-foreground"
			aria-haspopup="listbox"
			aria-expanded={open}
			aria-label={`${m.header_environment_select_label()}: ${selected?.name ?? ''}`}
			onclick={toggleOpen}
		>
			{#if selectedColor}
				{@render colorDot(selectedColor)}
			{:else}
				<span class="icon-[lucide--layers] size-3.5 text-muted-foreground" aria-hidden="true"
				></span>
			{/if}
			<span>{selected?.name ?? ''}</span>
			<span
				class="icon-[lucide--chevron-down] size-3.5 text-muted-foreground transition-transform duration-150 {open
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			></span>
		</button>

		{#if open}
			<ul
				class="absolute top-[calc(100%+0.4rem)] right-0 z-30 flex min-w-40 flex-col gap-0.5 rounded-xl border border-border bg-surface p-1.5"
				role="listbox"
				aria-label={m.header_environment_select_label()}
			>
				{#each environments as environment (environment.id)}
					<li>
						<button
							type="button"
							class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-foreground hover:bg-surface-muted {environment.id ===
							selectedEnvironmentId
								? 'bg-accent text-accent-foreground'
								: ''}"
							role="option"
							aria-selected={environment.id === selectedEnvironmentId}
							onclick={() => choose(environment.id)}
						>
							{#if anyColored}
								{@render colorDot(resolveEnvironmentColor(environment.color))}
							{/if}
							{environment.name}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}
