import { describe, expect, it } from 'vitest';
import type { WatchlistEntry } from '@/lib/watchlist';
import type { RecommendedFilm } from './types';
import { mergeSuggestions, pickSeeds, suggestionReason, type SeedRef } from './watchlist-suggestions';

const entry = (filmId: number, addedAt: string, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt,
	...overrides,
});

const film = (id: number, vote_average = 7, vote_count = 1000): RecommendedFilm => ({
	id,
	title: `Rec ${id}`,
	release_year: '2000',
	poster_path: `/p${id}.jpg`,
	vote_average,
	vote_count,
});

const seed = (filmId: number): SeedRef => ({ filmId, title: `Film ${filmId}` });

describe('pickSeeds', () => {
	it('takes the five most recently added, watched or not', () => {
		const watchlist = [
			entry(1, '2026-01-01T00:00:00.000Z'),
			entry(2, '2026-01-06T00:00:00.000Z', { watchedAt: '2026-01-07T00:00:00.000Z' }),
			entry(3, '2026-01-03T00:00:00.000Z'),
			entry(4, '2026-01-04T00:00:00.000Z'),
			entry(5, '2026-01-05T00:00:00.000Z'),
			entry(6, '2026-01-02T00:00:00.000Z'),
		];

		expect(pickSeeds(watchlist).map(s => s.filmId)).toEqual([2, 5, 4, 3, 6]);
	});

	it('breaks addedAt ties by filmId', () => {
		const watchlist = [entry(3, '2026-01-01T00:00:00.000Z'), entry(1, '2026-01-01T00:00:00.000Z')];

		expect(pickSeeds(watchlist).map(s => s.filmId)).toEqual([1, 3]);
	});

	it('returns every film when there are fewer than five', () => {
		expect(pickSeeds([entry(1, '2026-01-01T00:00:00.000Z')])).toEqual([{ filmId: 1, title: 'Film 1' }]);
	});
});

describe('mergeSuggestions', () => {
	it('ranks a film recommended by more seeds first, even with a lower rating', () => {
		const result = mergeSuggestions([
			{ seed: seed(1), films: [film(10, 9, 5000), film(20, 5, 100)] },
			{ seed: seed(2), films: [film(20, 5, 100)] },
		], new Set());

		expect(result.map(s => s.film.id)).toEqual([20, 10]);
		expect(result[0].seeds).toEqual([seed(1), seed(2)]);
	});

	it('ranks equal seed counts by weighted rating', () => {
		const result = mergeSuggestions([
			{ seed: seed(1), films: [film(10, 9, 5), film(20, 7.8, 5000)] },
		], new Set());

		expect(result.map(s => s.film.id)).toEqual([20, 10]);
	});

	it('falls back to first-seen order on a full tie', () => {
		const result = mergeSuggestions([
			{ seed: seed(1), films: [film(30)] },
			{ seed: seed(2), films: [film(10)] },
		], new Set());

		expect(result.map(s => s.film.id)).toEqual([30, 10]);
	});

	it('excludes ids already on the watchlist', () => {
		const result = mergeSuggestions([
			{ seed: seed(1), films: [film(2), film(10), film(3)] },
		], new Set([1, 2, 3]));

		expect(result.map(s => s.film.id)).toEqual([10]);
	});

	it('respects the limit', () => {
		const films = Array.from({ length: 10 }, (_, i) => film(100 + i));

		expect(mergeSuggestions([{ seed: seed(1), films }], new Set())).toHaveLength(6);
		expect(mergeSuggestions([{ seed: seed(1), films }], new Set(), 3)).toHaveLength(3);
	});
});

describe('suggestionReason', () => {
	it('names the one seed', () => {
		expect(suggestionReason({ film: film(10), seeds: [seed(1)] })).toEqual({ kind: 'single', title: 'Film 1' });
	});

	it('counts two or more seeds', () => {
		expect(suggestionReason({ film: film(10), seeds: [seed(1), seed(2)] })).toEqual({ kind: 'multi', count: 2 });
	});
});
