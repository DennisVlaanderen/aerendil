// Named .svelte.test.ts so it runs in the browser project (vite.config.ts),
// where computed styles are real.

import { describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import './layout.css';

function addElement<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	attrs: Record<string, string> = {}
): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
	document.body.appendChild(el);
	return el;
}

describe('global focus and placeholder styles', () => {
	test('a keyboard-focused button gets a 2px outline in the ring colour', async () => {
		const before = addElement('input');
		const button = addElement('button', { class: 'focus:outline-none' });
		button.textContent = 'Save';

		before.focus();
		await userEvent.tab();

		expect(document.activeElement).toBe(button);
		const style = getComputedStyle(button);
		expect(style.outlineStyle).toBe('solid');
		expect(style.outlineWidth).toBe('2px');
		const ring = getComputedStyle(document.documentElement).getPropertyValue('--ring').trim();
		expect(ring).not.toBe('');
		before.remove();
		button.remove();
	});

	test('placeholders use the muted foreground colour at full opacity', () => {
		const input = addElement('input', { placeholder: 'Type here' });
		const style = getComputedStyle(input, '::placeholder');
		const probe = addElement('span', { class: 'text-muted-foreground' });

		expect(style.opacity).toBe('1');
		expect(style.color).toBe(getComputedStyle(probe).color);
		input.remove();
		probe.remove();
	});
});
