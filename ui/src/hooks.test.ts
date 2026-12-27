import { describe, expect, it } from 'vitest';
import { reroute } from './hooks';

type RerouteEvent = Parameters<typeof reroute>[0];

const routeFor = (url: string) => reroute({ url: new URL(url), fetch } as RerouteEvent);

describe('reroute', () => {
	it('routes a localized URL to its unlocalized route', () => {
		expect(routeFor('http://localhost/nl-nl/dashboard/flags')).toBe('/dashboard/flags');
	});

	it('leaves a base-locale URL as it is', () => {
		expect(routeFor('http://localhost/dashboard/flags')).toBe('/dashboard/flags');
	});
});
