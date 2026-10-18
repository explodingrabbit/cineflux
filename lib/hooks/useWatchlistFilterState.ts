'use client';

import { useCallback, useMemo } from 'react';
import {
	EMPTY_MOOD_FILTER,
	MOOD_AXES,
	isProviderIds,
	type GenreFilter,
	type MoodFilter,
	type WatchlistFilters,
} from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Each piece persists under its own localStorage key, independently of the
// others — which providers are picked is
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

// The watchlist's filters, as one value that keeps its identity until a
// filter changes. setFilters writes only the filters it's given.
export function useWatchlistFilterState() {
	const [mood, setMood] = useLocalStorageState<MoodFilter>(MOOD_FILTER_STORAGE_KEY, EMPTY_MOOD_FILTER, isMoodFilter);
	const [genre, setGenre] = useLocalStorageState<GenreFilter>(GENRE_FILTER_STORAGE_KEY, [], isGenreFilter);
	const [providerIds, setProviderIds] = useLocalStorageState<number[]>(PROVIDER_IDS_STORAGE_KEY, [], isProviderIds);
	const [providerEnabled, setProviderEnabled] = useLocalStorageState<boolean>(
		PROVIDER_ENABLED_STORAGE_KEY,
		false,
		isBoolean
	);

	const filters: WatchlistFilters = useMemo(
		() => ({ mood, genre, provider: { enabled: providerEnabled, ids: providerIds } }),
		[mood, genre, providerEnabled, providerIds]
	);

	const setFilters = useCallback((change: Partial<WatchlistFilters>) => {
		if (change.mood) setMood(change.mood);
		if (change.genre) setGenre(change.genre);
		if (change.provider) {
			setProviderEnabled(change.provider.enabled);
			setProviderIds(change.provider.ids);
		}
	}, [setMood, setGenre, setProviderEnabled, setProviderIds]);

	return { filters, setFilters };
}
