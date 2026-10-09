'use client';

import type { GenreFilter } from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Shared by both call sites that own a GenreFilter (WatchlistPanel's own
// list view and the returning-user landing page) — previously each held an
// independent, unpersisted useState([]) of its own.
const GENRE_FILTER_STORAGE_KEY = 'cineflux:watchlist-genre-filter';

const isGenreFilter = (value: unknown): value is GenreFilter =>
	Array.isArray(value) && value.every(genre => typeof genre === 'string');

export function useGenreFilter() {
	return useLocalStorageState<GenreFilter>(GENRE_FILTER_STORAGE_KEY, [], isGenreFilter);
}
