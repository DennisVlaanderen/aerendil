import { afterEach, describe, expect, test } from 'vitest';
import { mount, unmount } from 'svelte';
import EnvironmentBadge from './EnvironmentBadge.svelte';

describe('EnvironmentBadge', () => {
	let component: ReturnType<typeof mount> | undefined;

	afterEach(() => {
		if (component) unmount(component);
		component = undefined;
		document.body.innerHTML = '';
	});

	function render(props: { label: string; color?: string }) {
		component = mount(EnvironmentBadge, { target: document.body, props });
		return document.body.querySelector('span') as HTMLSpanElement;
	}

	test('shows the label as plain text, not as a form control', () => {
		const badge = render({ label: 'Created in: Production' });

		expect(badge.textContent?.trim()).toBe('Created in: Production');
		expect(document.body.querySelector('input, select, textarea, button')).toBeNull();
		expect(badge.className).not.toContain('border');
	});

	test('shows a colour dot for a palette colour', () => {
		const badge = render({ label: 'Created in: Production', color: '4' });

		const dot = badge.querySelector<HTMLSpanElement>('span[aria-hidden="true"]');
		expect(dot?.style.backgroundColor).toBe('rgb(34, 197, 94)');
	});

	test('omits the dot when the environment has no valid colour', () => {
		const badge = render({ label: 'Created in: Staging', color: 'not-a-colour' });

		expect(badge.querySelector('span')).toBeNull();
	});
});
