import { describe, expect, it } from 'vitest';
import { fakeCookies, makeLoadEvent } from '#lib/test/bff.ts';
import { load } from './+page.server';

type Event = Parameters<typeof load>[0];

describe('dashboard page load', () => {
	it('reads and clears the flash reason', async () => {
		const cookies = fakeCookies({ 'aerendil.flash': 'route-not-found' });

		expect(await load(makeLoadEvent<Event>({ cookies }))).toEqual({
			flashReason: 'route-not-found'
		});
		expect(cookies.delete).toHaveBeenCalledWith('aerendil.flash', { path: '/' });
	});

	it('has no flash reason without the cookie', async () => {
		const cookies = fakeCookies();

		expect(await load(makeLoadEvent<Event>({ cookies }))).toEqual({ flashReason: null });
		expect(cookies.delete).not.toHaveBeenCalled();
	});
});
