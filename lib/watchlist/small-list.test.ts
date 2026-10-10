import { describe, expect, it } from 'vitest';
import { isSmallWatchlist, SMALL_WATCHLIST_MAX_FILMS } from './small-list';
import type { WatchlistEntry } from './index';

const list = (length: number): WatchlistEntry[] =>
	Array.from({ length }, (_, i) => ({ filmId: i + 1, title: `Film ${i + 1}`, year: null, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' }));

describe('isSmallWatchlist', () => {
	it('is false for an empty list', () => {
		expect(isSmallWatchlist(list(0))).toBe(false);
	});

	it('is true from one film up to the threshold', () => {
		expect(isSmallWatchlist(list(1))).toBe(true);
		expect(isSmallWatchlist(list(SMALL_WATCHLIST_MAX_FILMS))).toBe(true);
	});

	it('is false past the threshold', () => {
		expect(isSmallWatchlist(list(SMALL_WATCHLIST_MAX_FILMS + 1))).toBe(false);
	});
});
