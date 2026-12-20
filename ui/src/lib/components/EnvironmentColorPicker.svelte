<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { ENVIRONMENT_COLORS } from '#lib/environment-colors.ts';

	// Submits under `name`: a palette key ('1'-'6'), a custom hex, or '' for no color.
	interface Props {
		name: string;
		label: string;
		value?: string;
	}

	let { name, label, value = $bindable('') }: Props = $props();

	const id = $props.id();
	// form.reset() clears the swatch radios and Svelte writes null into the
	// bound group, so treat a missing value as "no color".
	const color = $derived(value ?? '');
	const isCustom = $derived(color.startsWith('#'));
	const customHex = $derived(isCustom ? toLongHex(color) : '#6b7280');

	// <input type="color"> only accepts #rrggbb, so expand the short #rgb form.
	function toLongHex(hex: string): string {
		return hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
	}

	// Keyed like ENVIRONMENT_COLORS, so each swatch is announced by its color name.
	const presetNames: Record<string, () => string> = {
		'1': m.environments_color_red,
		'2': m.environments_color_amber,
		'3': m.environments_color_yellow,
		'4': m.environments_color_green,
		'5': m.environments_color_blue,
		'6': m.environments_color_violet
	};

	const swatch =
		'flex size-7 items-center justify-center rounded-full border border-border peer-checked:ring-2 peer-checked:ring-ring peer-checked:ring-offset-2 peer-checked:ring-offset-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring';
</script>

<fieldset class="grid gap-1.5">
	<legend class="mb-1.5 text-sm font-medium text-foreground">{label}</legend>
	<input type="hidden" {name} value={color} />

	<div class="flex flex-wrap items-center gap-3">
		<label class="cursor-pointer" title={m.environments_color_none()}>
			<input type="radio" name="{id}-swatch" value="" bind:group={value} class="peer sr-only" />
			<span class="{swatch} bg-background text-muted-foreground">
				<span class="icon-[lucide--ban] size-4" aria-hidden="true"></span>
			</span>
			<span class="sr-only">{m.environments_color_none()}</span>
		</label>

		{#each Object.entries(ENVIRONMENT_COLORS) as [key, hex] (key)}
			{@const presetName = presetNames[key]()}
			<label class="cursor-pointer" title={presetName}>
				<input
					type="radio"
					name="{id}-swatch"
					value={key}
					bind:group={value}
					class="peer sr-only"
				/>
				<span class={swatch} style:background-color={hex}></span>
				<span class="sr-only">{presetName}</span>
			</label>
		{/each}

		<label class="relative cursor-pointer" title={m.environments_color_custom()}>
			<input
				type="color"
				value={customHex}
				oninput={(event) => (value = event.currentTarget.value)}
				aria-label={m.environments_color_custom()}
				class="peer absolute inset-0 size-full cursor-pointer opacity-0"
			/>
			<span
				class="{swatch} {isCustom
					? 'ring-2 ring-ring ring-offset-2 ring-offset-surface'
					: ''} text-white"
				style:background={isCustom
					? customHex
					: 'conic-gradient(#ef4444, #eab308, #22c55e, #3b82f6, #8b5cf6, #ef4444)'}
			>
				<span class="icon-[lucide--pipette] size-3.5 drop-shadow" aria-hidden="true"></span>
			</span>
		</label>
	</div>
</fieldset>
