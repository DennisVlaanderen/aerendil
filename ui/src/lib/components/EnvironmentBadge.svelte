<script lang="ts">
	import { resolveEnvironmentColor } from '#lib/environment-colors.ts';

	let { label, color }: { label: string; color?: string } = $props();

	const dotColor = $derived(resolveEnvironmentColor(color));
</script>

<!-- Read-only information, so it is deliberately styled as a pill rather
than with the border and padding of a form field. -->
<span
	class="inline-flex items-center gap-1.5 justify-self-start rounded-full bg-surface-muted px-2.5 py-0.5 text-sm font-normal text-foreground"
>
	{#if dotColor}
		<span
			class="size-2.5 shrink-0 rounded-full"
			style:background-color={dotColor}
			aria-hidden="true"
		></span>
	{/if}
	{label}
</span>
