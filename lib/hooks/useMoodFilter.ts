'use client';

import { EMPTY_MOOD_FILTER, MOOD_AXES, type MoodFilter } from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Shared across every reader — the landing page's mood filter bar and the
// Watchlist dialog's own filters sheet pick from the same selection rather
// than each holding an independent copy (see plans/watchlist-landing-mood-
// filter.md).
const MOOD_FILTER_STORAGE_KEY = 'cineflux:watchlist-mood-filter';

const isMoodFilter = (value: unknown): value is MoodFilter => {
	if (typeof value !== 'object' || value === null) return false;
	const record = value as Record<string, unknown>;
	return MOOD_AXES.every(axis => record[axis] === -1 || record[axis] === 0 || record[axis] === 1);
};

export function useMoodFilter() {
	return useLocalStorageState<MoodFilter>(MOOD_FILTER_STORAGE_KEY, EMPTY_MOOD_FILTER, isMoodFilter);
}
