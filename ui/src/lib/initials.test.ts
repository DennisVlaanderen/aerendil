import { describe, expect, it } from 'vitest';
import { getInitials } from './initials';

describe('getInitials', () => {
	it.each([
		['alice', 'AL'],
		['a', 'A'],
		['alice.smith', 'AS'],
		['bob_de-vries', 'BD'],
		['  carol  dane ', 'CD'],
		['', '?'],
		['._-', '?']
	])('%j gives %j', (username, expected) => {
		expect(getInitials(username)).toBe(expected);
	});
});
