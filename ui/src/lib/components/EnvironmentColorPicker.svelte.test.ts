import { afterEach, describe, expect, test, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { getLocale, overwriteGetLocale } from '#lib/paraglide/runtime.js';
import EnvironmentColorPicker from './EnvironmentColorPicker.svelte';

const props = { name: 'color', label: 'Color' };
const baseGetLocale = getLocale;

const submittedValue = (container: HTMLElement) =>
	container.querySelector<HTMLInputElement>('input[type="hidden"]')?.value;

describe('EnvironmentColorPicker', () => {
	afterEach(() => overwriteGetLocale(baseGetLocale));

	test('names each preset swatch by its color', async () => {
		const screen = await render(EnvironmentColorPicker, props);

		for (const name of ['Red', 'Amber', 'Yellow', 'Green', 'Blue', 'Violet']) {
			const radio = screen.getByRole('radio', { name });
			await expect.element(radio).toBeInTheDocument();
			expect(radio.element().closest('label')?.title).toBe(name);
		}
	});

	test('names the preset swatches in Dutch', async () => {
		overwriteGetLocale(() => 'nl-nl');
		const screen = await render(EnvironmentColorPicker, props);

		for (const name of ['Rood', 'Amber', 'Geel', 'Groen', 'Blauw', 'Violet']) {
			await expect.element(screen.getByRole('radio', { name })).toBeInTheDocument();
		}
	});

	test('submits the palette key of the chosen swatch', async () => {
		const screen = await render(EnvironmentColorPicker, props);

		await screen.getByRole('radio', { name: 'Red' }).click();
		expect(submittedValue(screen.container)).toBe('1');

		await screen.getByRole('radio', { name: 'Violet' }).click();
		expect(submittedValue(screen.container)).toBe('6');
	});

	test('survives a form reset and submits an empty value', async () => {
		const form = document.createElement('form');
		document.body.append(form);

		const component = mount(EnvironmentColorPicker, {
			target: form,
			props: { ...props, value: '4' }
		});

		expect(() => form.reset()).not.toThrow();
		await tick();
		expect(submittedValue(form)).toBe('');

		unmount(component);
		form.remove();
	});

	test('submits a custom colour picked with the colour input', async () => {
		const screen = await render(EnvironmentColorPicker, props);
		const custom = screen.getByLabelText('Custom color');

		await expect.element(custom).toHaveValue('#6b7280');
		const input = custom.element() as HTMLInputElement;
		input.value = '#123456';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(submittedValue(screen.container)).toBe('#123456'));
	});

	test('expands a short custom hex for the colour input', async () => {
		const screen = await render(EnvironmentColorPicker, { ...props, value: '#abc' });

		await expect.element(screen.getByLabelText('Custom color')).toHaveValue('#aabbcc');
		expect(submittedValue(screen.container)).toBe('#abc');
	});
});
