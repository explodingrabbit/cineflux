// Type-only — lib/tmdb/film.ts pulls in 'server-only' transitively (via its
// own client.ts), but a `import type` is erased entirely at compile time, so
// it carries none of that into this client-safe module. Same pattern
// FilmLinks.tsx already relies on for the same two types.
import type { WatchProviders, WatchProvider } from '@/lib/tmdb/film';
import type { WatchlistEntry } from './index';

// A watch provider as stored on a WatchlistEntry — just enough to render an
// icon and filter by it, not the full TMDB shape (which also carries
// display_priority and is split by flatrate/free/ads/rent/buy).
// FilmLinks' own three where-to-watch groups (Free / Stream / Rent or Buy),
// collapsed from TMDB's five raw categories (free+ads merge into "free",
// rent+buy merge into "rentBuy") — the provider filter groups its catalogue
// the same way, so a provider sits in one bucket consistently rather than
// exposing all five.
export type ProviderKind = 'free' | 'flatrate' | 'rentBuy';

export type WatchlistProvider = { id: number; name: string; logoPath: string | null; kind: ProviderKind };

// Flattens TMDB's category-nested response into one deduped list ordered by
// kind then display_priority — unlike FilmLinks (which can show the same
// provider under more than one of its groups for a single film), this
// collapses each provider to a single kind, since the provider filter's
// catalogue needs to put it in exactly one bucket. The same provider can
// appear under more than one TMDB category for a film (e.g. both rent and
// buy, or both flatrate and free); free > flatrate > rentBuy precedence
// picks the most valuable way to watch it as that provider's kind here.
const KIND_PRECEDENCE: Record<ProviderKind, number> = { free: 0, flatrate: 1, rentBuy: 2 };

export const flattenWatchProviders = (providers: WatchProviders | null): WatchlistProvider[] => {
	if (!providers) return [];
	const tagged: Array<WatchProvider & { kind: ProviderKind }> = [
		...(providers.free ?? []).map(p => ({ ...p, kind: 'free' as const })),
		...(providers.ads ?? []).map(p => ({ ...p, kind: 'free' as const })),
		...(providers.flatrate ?? []).map(p => ({ ...p, kind: 'flatrate' as const })),
		...(providers.rent ?? []).map(p => ({ ...p, kind: 'rentBuy' as const })),
		...(providers.buy ?? []).map(p => ({ ...p, kind: 'rentBuy' as const })),
	];
	const sorted = tagged.sort((a, b) => (
		KIND_PRECEDENCE[a.kind] - KIND_PRECEDENCE[b.kind] || a.display_priority - b.display_priority
	));
	const seen = new Set<number>();
	const result: WatchlistProvider[] = [];
	for (const p of sorted) {
		if (seen.has(p.provider_id)) continue;
		seen.add(p.provider_id);
		result.push({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path, kind: p.kind });
	}
	return result;
};

// How long a film's stored provider snapshot is trusted before the
// background refresh (see sync.ts) treats it as due for a re-fetch —
// providers change often enough (licensing deals, regional catalogue
// shuffles) that a one-time fetch at add time would go stale silently.
export const PROVIDERS_STALE_MS = 7 * 24 * 60 * 60 * 1000;

const VALID_PROVIDER_KINDS: ReadonlySet<string> = new Set<ProviderKind>(['free', 'flatrate', 'rentBuy']);

// Also stale if the region changed (e.g. travelling) — a snapshot fetched
// for a different region isn't just old, it's for the wrong catalogue
// entirely — or if any stored provider predates `kind` (added after this
// field already existed on some watchlists) and so has none: without this,
// a snapshot that already has `providers` would never be considered due for
// a re-fetch on its own, leaving it permanently missing `kind` and
// invisible to every group in ProviderFilterPanel until the 7-day window or
// a region change happened to roll around. `now` is a parameter for the
// same testability reason formatRelativeAddedAt takes one.
export const isProvidersStale = (entry: WatchlistEntry, region: string, now: Date = new Date()): boolean => {
	if (!entry.providers || !entry.providersFetchedAt || entry.providersRegion !== region) return true;
	if (entry.providers.some(p => !VALID_PROVIDER_KINDS.has(p.kind))) return true;
	return now.getTime() - new Date(entry.providersFetchedAt).getTime() > PROVIDERS_STALE_MS;
};

// Unlike mood/genre, "which providers are picked" and "is the filter
// actually applying" are tracked separately — toggling the filter off
// doesn't forget the picks, so turning it back on restores them (see
// filter-by-provider.md). isProviderFilterActive requires both: a filter
// that's on but has nothing picked yet doesn't narrow anything either.
export type ProviderFilter = { enabled: boolean; ids: number[] };

export const EMPTY_PROVIDER_FILTER: ProviderFilter = { enabled: false, ids: [] };

// Shape guard for a value read back from localStorage (see
// useLocalStorageState in WatchlistPanel.tsx) — a stale value from an
// earlier version of this type, or corrupted storage, falls back to
// EMPTY_PROVIDER_FILTER instead of being trusted as-is.
export const isProviderFilter = (value: unknown): value is ProviderFilter => {
	if (typeof value !== 'object' || value === null) return false;
	const { enabled, ids } = value as ProviderFilter;
	return typeof enabled === 'boolean' && Array.isArray(ids) && ids.every(id => typeof id === 'number');
};

// Shape guard for the ids-only value useProviderFilter persists (see
// lib/hooks/useProviderFilter.ts) — just the picks, not the on/off switch,
// which that hook keeps in memory only rather than persisting alongside them.
export const isProviderIds = (value: unknown): value is number[] =>
	Array.isArray(value) && value.every(id => typeof id === 'number');

export const isProviderFilterActive = (filter: ProviderFilter): boolean => filter.enabled && filter.ids.length > 0;

// OR semantics, same rationale as matchesGenreFilter — any one of the picked
// providers is enough.
export const matchesProviderFilter = (entry: WatchlistEntry, filter: ProviderFilter): boolean => {
	if (!isProviderFilterActive(filter)) return true;
	if (!entry.providers) return false;
	return entry.providers.some(p => filter.ids.includes(p.id));
};

// The picked-and-present providers for this entry, in the entry's own
// provider order — for showing only the providers a row was actually
// matched on, alongside matchesProviderFilter's yes/no. Empty whenever the
// filter isn't active, same convention as pickedProviderNames below.
export const matchedProviders = (entry: WatchlistEntry, filter: ProviderFilter): WatchlistProvider[] =>
	isProviderFilterActive(filter) ? (entry.providers ?? []).filter(p => filter.ids.includes(p.id)) : [];

export type ProviderCount = { id: number; name: string; logoPath: string | null; kind: ProviderKind; count: number };

// Every provider actually present across the watchlist, with how many
// entries have it — the option list for the provider filter chips, same
// convention as genreCountsForWatchlist. First-seen name/logoPath/kind wins
// for a given id; in practice a provider's own name/logo/kind don't vary
// between films.
export const providerCountsForWatchlist = (watchlist: WatchlistEntry[]): ProviderCount[] => {
	const counts = new Map<number, Omit<ProviderCount, 'id'>>();
	for (const entry of watchlist) {
		for (const provider of entry.providers ?? []) {
			const existing = counts.get(provider.id);
			if (existing) existing.count += 1;
			else counts.set(provider.id, { name: provider.name, logoPath: provider.logoPath, kind: provider.kind, count: 1 });
		}
	}
	return [...counts.entries()]
		.map(([id, v]) => ({ id, ...v }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

// The human-readable name for each picked provider, in providerCounts' own
// (popularity) order — for the results-view summary pill, same role
// pickedMoodLabels plays for mood.
export const pickedProviderNames = (
	filter: ProviderFilter,
	providerCounts: Array<{ id: number; name: string }>
): string[] =>
	isProviderFilterActive(filter) ? providerCounts.filter(p => filter.ids.includes(p.id)).map(p => p.name) : [];
