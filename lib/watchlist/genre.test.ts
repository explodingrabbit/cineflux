import { describe, expect, it } from 'vitest';
import {
	isGenreFilterActive,
	matchesGenreFilter,
	genreMatchCount,
	matchedGenreLabels,
	genreCountsForWatchlist,
} from './genre';
import type { WatchlistEntry } from './index';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

describe('genre filter', () => {
	describe('isGenreFilterActive', () => {
		it('is false when nothing is picked', () => {
			expect(isGenreFilterActive([])).toBe(false);
		});

		it('is true when any genre is picked', () => {
			expect(isGenreFilterActive(['Horror'])).toBe(true);
		});
	});

	describe('matchesGenreFilter', () => {
		it('matches everything when no genre is picked, including an entry with no genres', () => {
			expect(matchesGenreFilter(entry(1), [])).toBe(true);
			expect(matchesGenreFilter(entry(1, { genres: ['Horror'] }), [])).toBe(true);
		});

		it('excludes an entry with no genres once any genre is picked', () => {
			expect(matchesGenreFilter(entry(1), ['Horror'])).toBe(false);
		});

		it('ORs picked genres together — matching just one is enough', () => {
			expect(matchesGenreFilter(entry(1, { genres: ['Horror'] }), ['Horror', 'Comedy'])).toBe(true);
		});

		it('excludes an entry whose genres overlap none of the picks', () => {
			expect(matchesGenreFilter(entry(1, { genres: ['Drama'] }), ['Horror', 'Comedy'])).toBe(false);
		});
	});

	describe('genreMatchCount', () => {
		it('is 0 when the entry has no genres', () => {
			expect(genreMatchCount(entry(1), ['Horror', 'Comedy'])).toBe(0);
		});

		it('is 0 when no picked genre overlaps', () => {
			expect(genreMatchCount(entry(1, { genres: ['Drama'] }), ['Horror', 'Comedy'])).toBe(0);
		});

		it('counts how many of the picked genres the entry has', () => {
			expect(genreMatchCount(entry(1, { genres: ['Horror', 'Comedy', 'Drama'] }), ['Horror', 'Comedy'])).toBe(2);
		});
	});

	describe('matchedGenreLabels', () => {
		it('is empty when the entry has no genres', () => {
			expect(matchedGenreLabels(entry(1), ['Horror'])).toEqual([]);
		});

		it('returns only the picked-and-present genres, in the entry\'s own order', () => {
			expect(matchedGenreLabels(entry(1, { genres: ['Drama', 'Horror', 'Comedy'] }), ['Comedy', 'Horror'])).toEqual([
				'Horror',
				'Comedy',
			]);
		});
	});

	describe('genreCountsForWatchlist', () => {
		it('is empty for an empty watchlist', () => {
			expect(genreCountsForWatchlist([])).toEqual([]);
		});

		it('ignores entries with no genres', () => {
			expect(genreCountsForWatchlist([entry(1)])).toEqual([]);
		});

		it('counts each genre across entries and sorts by count descending', () => {
			const watchlist = [
				entry(1, { genres: ['Horror', 'Comedy'] }),
				entry(2, { genres: ['Horror'] }),
				entry(3, { genres: ['Drama'] }),
			];
			expect(genreCountsForWatchlist(watchlist)).toEqual([
				{ name: 'Horror', count: 2 },
				{ name: 'Comedy', count: 1 },
				{ name: 'Drama', count: 1 },
			]);
		});

		it('breaks a count tie alphabetically', () => {
			const watchlist = [entry(1, { genres: ['Western'] }), entry(2, { genres: ['Comedy'] })];
			expect(genreCountsForWatchlist(watchlist)).toEqual([
				{ name: 'Comedy', count: 1 },
				{ name: 'Western', count: 1 },
			]);
		});

		it('keeps every genre in whole-watchlist order but counts only the given entries', () => {
			const watchlist = [
				entry(1, { genres: ['Horror'] }),
				entry(2, { genres: ['Horror'] }),
				entry(3, { genres: ['Drama'] }),
			];
			expect(genreCountsForWatchlist(watchlist, [watchlist[2]])).toEqual([
				{ name: 'Horror', count: 0 },
				{ name: 'Drama', count: 1 },
			]);
		});
	});
});
