import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getLocale, setLocale } from '#lib/paraglide/runtime.js';
import { Locale } from './paraglide.svelte';

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));

vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/login') } }));

describe('Locale', () => {
	let initialLang: string;

	beforeEach(() => {
		initialLang = document.documentElement.lang;
		document.documentElement.lang = 'en';
		goto.mockClear();
	});

	afterEach(() => {
		document.documentElement.lang = initialLang;
	});

	test('reads the initial locale from <html lang>', () => {
		document.documentElement.lang = 'nl-nl';
		new Locale();

		expect(getLocale()).toBe('nl-nl');
	});

	test('setLocale updates <html lang> without a reload', () => {
		new Locale();

		setLocale('nl-nl');

		expect(document.documentElement.lang).toBe('nl-nl');
		expect(getLocale()).toBe('nl-nl');
	});

	test('setLocale navigates to the current route in the new locale', () => {
		new Locale();

		setLocale('nl-nl');

		expect(goto).toHaveBeenCalledExactlyOnceWith(new URL('/nl-nl/login', location.origin).href);
	});
});
