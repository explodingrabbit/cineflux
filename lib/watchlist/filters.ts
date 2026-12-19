import { EMPTY_GENRE_FILTER, genreMatchCount, isGenreFilterActive, matchesGenreFilter, type GenreFilter } from './genre';
import { EMPTY_MOOD_FILTER, isMoodFilterActive, matchesMoodFilter, moodMatchStrength, pickedMoodLabels, type MoodFilter } from './mood';
import {
	EMPTY_PROVIDER_FILTER,
	isProviderFilterActive,
	matchesProviderFilter,
	pickedProviderNames,
	type ProviderCount,
	type ProviderFilter,
} from './providers';
import type { WatchlistEntry } from './index';

export type WatchlistFilters = {
	mood: MoodFilter;
	genre: GenreFilter;
	provider: ProviderFilter;
};

export type FilterFacetKey = 'mood' | 'genre' | 'providers';

// Where the filters dialog is scrolled to as it opens: the top, or a facet's
// own section.
export type FiltersDialogStart = 'top' | FilterFacetKey;

// Unique only while a page renders a single filter sheet.
export const filterSectionId = (key: FilterFacetKey) => `filter-section-${key}`;

export const NO_FILTERS: WatchlistFilters = {
	mood: EMPTY_MOOD_FILTER,
	genre: EMPTY_GENRE_FILTER,
	provider: EMPTY_PROVIDER_FILTER,
};

// One kind of filter, as every part of the page that filters sees it.
export type FilterFacet = {
	key: FilterFacetKey;
	label: string;
	isActive: (filters: WatchlistFilters) => boolean;
	matches: (entry: WatchlistEntry, filters: WatchlistFilters) => boolean;
	// How strongly an entry matches, for ranking. Absent for a pass/fail
	// facet.
	rank?: (entry: WatchlistEntry, filters: WatchlistFilters) => number;
	// For the summary pill. providerCounts supplies provider names.
	pickedLabels: (filters: WatchlistFilters, providerCounts: ProviderCount[]) => string[];
	clear: (filters: WatchlistFilters) => Partial<WatchlistFilters>;
};

const MOOD_FACET: FilterFacet = {
	key: 'mood',
	label: 'Mood',
	isActive: filters => isMoodFilterActive(filters.mood),
	matches: (entry, filters) => matchesMoodFilter(entry, filters.mood),
	rank: (entry, filters) => moodMatchStrength(entry, filters.mood),
	pickedLabels: filters => pickedMoodLabels(filters.mood),
	clear: () => ({ mood: EMPTY_MOOD_FILTER }),
};

const GENRE_FACET: FilterFacet = {
	key: 'genre',
	label: 'Genre',
	isActive: filters => isGenreFilterActive(filters.genre),
	matches: (entry, filters) => matchesGenreFilter(entry, filters.genre),
	rank: (entry, filters) => genreMatchCount(entry, filters.genre),
	pickedLabels: filters => filters.genre,
	clear: () => ({ genre: EMPTY_GENRE_FILTER }),
};

const PROVIDER_FACET: FilterFacet = {
	key: 'providers',
	label: 'Watch providers',
	isActive: filters => isProviderFilterActive(filters.provider),
	matches: (entry, filters) => matchesProviderFilter(entry, filters.provider),
	pickedLabels: (filters, providerCounts) => pickedProviderNames(filters.provider, providerCounts),
	// Switches filtering off without forgetting which providers were picked.
	clear: filters => ({ provider: { ...filters.provider, enabled: false } }),
};

// In ranking order: entries rank by the first facet's rank, and each later
// facet breaks ties left by the ones before it.
export const FILTER_FACETS: FilterFacet[] = [MOOD_FACET, GENRE_FACET, PROVIDER_FACET];

export const isAnyFilterActive = (filters: WatchlistFilters): boolean =>
	FILTER_FACETS.some(facet => facet.isActive(filters));

// Whether an active filter orders films by how well they match, as opposed to
// only passing or failing them. A pass/fail filter alone leaves every result tied.
export const isMatchRankingActive = (filters: WatchlistFilters): boolean =>
	FILTER_FACETS.some(facet => facet.rank !== undefined && facet.isActive(filters));

export const matchesFilters = (entry: WatchlistEntry, filters: WatchlistFilters): boolean =>
	FILTER_FACETS.every(facet => facet.matches(entry, filters));

// Stronger matches first.
export const compareByFilterRank = (filters: WatchlistFilters) => (a: WatchlistEntry, b: WatchlistEntry): number => {
	for (const facet of FILTER_FACETS) {
		if (!facet.rank) continue;
		const diff = facet.rank(b, filters) - facet.rank(a, filters);
		if (diff !== 0) return diff;
	}
	return 0;
};

export const clearedFilters = (filters: WatchlistFilters): WatchlistFilters => {
	let cleared = filters;
	for (const facet of FILTER_FACETS) {
		cleared = { ...cleared, ...facet.clear(filters) };
	}
	return cleared;
};
