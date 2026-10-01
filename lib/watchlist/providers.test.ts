import { describe, expect, it } from 'vitest';
import {
	isProviderFilter,
	isProviderFilterActive,
	matchesProviderFilter,
	matchedProviders,
	providerCountsForWatchlist,
	pickedProviderNames,
	flattenWatchProviders,
	isProvidersStale,
} from './providers';
import type { WatchlistEntry } from './index';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

describe('provider filter', () => {
	const netflix = { id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' as const };
	const stan = { id: 21, name: 'Stan', logoPath: null, kind: 'flatrate' as const };

	describe('isProviderFilter', () => {
		it('accepts a well-formed filter', () => {
			expect(isProviderFilter({ enabled: true, ids: [8, 21] })).toBe(true);
		});

		it('rejects non-objects', () => {
			expect(isProviderFilter(null)).toBe(false);
			expect(isProviderFilter('nope')).toBe(false);
		});

		it('rejects a non-boolean enabled', () => {
			expect(isProviderFilter({ enabled: 'yes', ids: [] })).toBe(false);
		});

		it('rejects a non-array or mistyped ids', () => {
			expect(isProviderFilter({ enabled: true, ids: 'nope' })).toBe(false);
			expect(isProviderFilter({ enabled: true, ids: ['8'] })).toBe(false);
		});
	});

	describe('isProviderFilterActive', () => {
		it('is false when off, even with picks', () => {
			expect(isProviderFilterActive({ enabled: false, ids: [8] })).toBe(false);
		});

		it('is false when on but nothing is picked', () => {
			expect(isProviderFilterActive({ enabled: true, ids: [] })).toBe(false);
		});

		it('is true only once both on and something is picked', () => {
			expect(isProviderFilterActive({ enabled: true, ids: [8] })).toBe(true);
		});
	});

	describe('matchesProviderFilter', () => {
		it('matches everything when the filter is off, including an entry with no providers', () => {
			expect(matchesProviderFilter(entry(1), { enabled: false, ids: [8] })).toBe(true);
		});

		it('matches everything when on but nothing is picked', () => {
			expect(matchesProviderFilter(entry(1), { enabled: true, ids: [] })).toBe(true);
		});

		it('excludes an entry with no providers once the filter is active', () => {
			expect(matchesProviderFilter(entry(1), { enabled: true, ids: [8] })).toBe(false);
		});

		it('ORs picked providers together — matching just one is enough', () => {
			expect(matchesProviderFilter(entry(1, { providers: [netflix] }), { enabled: true, ids: [8, 21] })).toBe(true);
		});

		it('excludes an entry whose providers overlap none of the picks', () => {
			expect(matchesProviderFilter(entry(1, { providers: [netflix] }), { enabled: true, ids: [21] })).toBe(false);
		});
	});

	describe('matchedProviders', () => {
		it('is empty when the filter is off, even with providers present', () => {
			expect(matchedProviders(entry(1, { providers: [netflix, stan] }), { enabled: false, ids: [8] })).toEqual([]);
		});

		it('is empty when the entry has no providers', () => {
			expect(matchedProviders(entry(1), { enabled: true, ids: [8] })).toEqual([]);
		});

		it('returns only the picked-and-present providers, in the entry\'s own order', () => {
			expect(matchedProviders(entry(1, { providers: [stan, netflix] }), { enabled: true, ids: [8] })).toEqual([netflix]);
		});
	});

	describe('providerCountsForWatchlist', () => {
		it('is empty for an empty watchlist', () => {
			expect(providerCountsForWatchlist([])).toEqual([]);
		});

		it('ignores entries with no providers', () => {
			expect(providerCountsForWatchlist([entry(1)])).toEqual([]);
		});

		it('counts each provider across entries and sorts by count descending', () => {
			const watchlist = [
				entry(1, { providers: [netflix, stan] }),
				entry(2, { providers: [netflix] }),
			];
			expect(providerCountsForWatchlist(watchlist)).toEqual([
				{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate', count: 2 },
				{ id: 21, name: 'Stan', logoPath: null, kind: 'flatrate', count: 1 },
			]);
		});
	});

	describe('pickedProviderNames', () => {
		const counts = [
			{ id: 8, name: 'Netflix' },
			{ id: 21, name: 'Stan' },
		];

		it('is empty when the filter is off, even with picks', () => {
			expect(pickedProviderNames({ enabled: false, ids: [8] }, counts)).toEqual([]);
		});

		it('returns the picked names in catalogue order when active', () => {
			expect(pickedProviderNames({ enabled: true, ids: [21, 8] }, counts)).toEqual(['Netflix', 'Stan']);
		});
	});

	describe('flattenWatchProviders', () => {
		it('is empty for null', () => {
			expect(flattenWatchProviders(null)).toEqual([]);
		});

		it('merges free+ads into "free" and rent+buy into "rentBuy", ordered free > flatrate > rentBuy', () => {
			const providers = {
				buy: [{ provider_id: 2, provider_name: 'Apple TV', logo_path: null, display_priority: 1 }],
				flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 2 }],
				ads: [{ provider_id: 99, provider_name: 'Tubi', logo_path: null, display_priority: 5 }],
			};
			expect(flattenWatchProviders(providers)).toEqual([
				{ id: 99, name: 'Tubi', logoPath: null, kind: 'free' },
				{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' },
				{ id: 2, name: 'Apple TV', logoPath: null, kind: 'rentBuy' },
			]);
		});

		it('orders providers within the same kind by display_priority', () => {
			const providers = {
				flatrate: [
					{ provider_id: 8, provider_name: 'Netflix', logo_path: null, display_priority: 2 },
					{ provider_id: 2, provider_name: 'Disney+', logo_path: null, display_priority: 1 },
				],
			};
			expect(flattenWatchProviders(providers).map(p => p.id)).toEqual([2, 8]);
		});

		it('dedupes a provider offered under more than one category, keeping the higher-precedence kind', () => {
			const providers = {
				flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 1 }],
				rent: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 5 }],
			};
			expect(flattenWatchProviders(providers)).toEqual([{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' }]);
		});
	});

	describe('isProvidersStale', () => {
		const now = new Date('2026-02-01T00:00:00.000Z');

		it('is stale when there are no providers yet', () => {
			expect(isProvidersStale(entry(1), 'AU', now)).toBe(true);
		});

		it('is stale when the stored region differs from the current one', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'US', providersFetchedAt: now.toISOString() });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});

		it('is not stale within the staleness window for the same region', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: '2026-01-29T00:00:00.000Z' });
			expect(isProvidersStale(e, 'AU', now)).toBe(false);
		});

		it('is stale once older than PROVIDERS_STALE_MS', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: '2026-01-01T00:00:00.000Z' });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});

		it('is stale when a stored provider predates `kind` and has none, even if otherwise fresh', () => {
			const legacyProvider = { id: 8, name: 'Netflix', logoPath: null } as unknown as typeof netflix;
			const e = entry(1, { providers: [legacyProvider], providersRegion: 'AU', providersFetchedAt: now.toISOString() });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});
	});
});
