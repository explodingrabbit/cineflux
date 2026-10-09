'use client';

import { useMemo } from 'react';
import {
	EMPTY_MOOD_FILTER,
	EMPTY_PROVIDER_FILTER,
	MOOD_AXES,
	isMoodFilterActive,
	isProviderFilterActive,
	isProviderIds,
	type GenreFilter,
	type MoodFilter,
	type ProviderFilter,
} from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Each piece persists under its own localStorage key, independently of the
// others — per plans/filter-by-provider.md, which providers are picked is
// remembered independently of whether the filter is actually switched on,
// so a reset/clear of one is never forced to touch another. Mood and genre
// get the same independence for free from using the same mechanism.
const MOOD_FILTER_STORAGE_KEY = 'cineflux:watchlist-mood-filter';
const GENRE_FILTER_STORAGE_KEY = 'cineflux:watchlist-genre-filter';
const PROVIDER_IDS_STORAGE_KEY = 'cineflux:watchlist-provider-filter';
const PROVIDER_ENABLED_STORAGE_KEY = 'cineflux:watchlist-provider-enabled';

const isMoodFilter = (value: unknown): value is MoodFilter => {
	if (typeof value !== 'object' || value === null) return false;
	const record = value as Record<string, unknown>;
	return MOOD_AXES.every(axis => record[axis] === -1 || record[axis] === 0 || record[axis] === 1);
};

const isGenreFilter = (value: unknown): value is GenreFilter =>
	Array.isArray(value) && value.every(genre => typeof genre === 'string');

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/**
 * The watchlist's three filter facets (mood, genre, watch provider) plus the
 * derived "is anything active" and "clear everything" every caller that owns
 * this state also needs — the landing page and (previously) the Watchlist
 * dialog's own filters view, which is why each facet used to be its own
 * hook. Collapsed into one now that the landing page is the only remaining
 * caller.
 */
export function useWatchlistFilterState() {
	const [moodFilter, setMoodFilter] = useLocalStorageState<MoodFilter>(
		MOOD_FILTER_STORAGE_KEY,
		EMPTY_MOOD_FILTER,
		isMoodFilter
	);
	const [genreFilter, setGenreFilter] = useLocalStorageState<GenreFilter>(GENRE_FILTER_STORAGE_KEY, [], isGenreFilter);
	const [providerIds, setProviderIds] = useLocalStorageState<number[]>(PROVIDER_IDS_STORAGE_KEY, [], isProviderIds);
	const [providerEnabled, setProviderEnabled] = useLocalStorageState<boolean>(
		PROVIDER_ENABLED_STORAGE_KEY,
		false,
		isBoolean
	);
	// Memoized so callers that depend on it by reference (a useMemo/useEffect
	// dependency array, React.memo, ...) don't see it change on every render
	// — without this it'd be a fresh object every call, even when neither
	// providerEnabled nor providerIds actually changed.
	const providerFilter: ProviderFilter = useMemo(
		() => ({ enabled: providerEnabled, ids: providerIds }),
		[providerEnabled, providerIds]
	);
	const setProviderFilter = (updater: ProviderFilter | ((prev: ProviderFilter) => ProviderFilter)) => {
		const next = typeof updater === 'function' ? (updater as (prev: ProviderFilter) => ProviderFilter)(providerFilter) : updater;
		setProviderEnabled(next.enabled);
		setProviderIds(next.ids);
	};

	const hasActiveFilters = isMoodFilterActive(moodFilter) || genreFilter.length > 0 || isProviderFilterActive(providerFilter);

	const clearAll = () => {
		setMoodFilter(EMPTY_MOOD_FILTER);
		setGenreFilter([]);
		setProviderFilter(EMPTY_PROVIDER_FILTER);
	};

	return {
		moodFilter,
		setMoodFilter,
		genreFilter,
		setGenreFilter,
		providerFilter,
		setProviderFilter,
		hasActiveFilters,
		clearAll,
	};
}
