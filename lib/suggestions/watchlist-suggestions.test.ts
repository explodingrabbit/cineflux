import { describe, expect, it } from 'vitest';
import type { WatchlistEntry } from '@/lib/watchlist';
import type { TmdbSearchResult } from '@/lib/film-search-match';
import type { RecommendedFilm, SuggestionFilm, SuggestionGroup } from './types';
import {
	chooseSources,
	isSameFilm,
	localDayKey,
	MAX_FALLBACK_SEEDS,
	MAX_SEEDS,
	MAX_SUGGESTIONS,
	MAX_UNWATCHED_SEEDS,
	mergeSuggestions,
	pickSeeds,
	resolvedToRecommended,
	RESOLVE_LIMIT,
	suggestionReason,
	themeCandidates,
	type SeedRef,
} from './watchlist-suggestions';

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

const seed = (filmId: number, watched = false): SeedRef => ({ filmId, title: `Film ${filmId}`, watched });

describe('localDayKey', () => {
	it('uses the local calendar date, zero-padded', () => {
		expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
		expect(localDayKey(new Date(2026, 10, 8, 0, 1))).toBe('2026-11-08');
	});
});

describe('pickSeeds', () => {
	const DAY = '2026-11-08';
	const ids = (seeds: SeedRef[]) => seeds.map(s => s.filmId);
	const sorted = (values: number[]) => [...values].sort((a, b) => a - b);

	const watched = (count: number) => Array.from({ length: count }, (_, i) => (
		entry(100 + i, '2026-01-01T00:00:00.000Z', { watchedAt: `2026-02-${String(30 - i).padStart(2, '0')}T00:00:00.000Z` })
	));
	const unwatched = (count: number) => Array.from({ length: count }, (_, i) => (
		entry(200 + i, `2026-01-${String(30 - (i % 30)).padStart(2, '0')}T00:00:00.000Z`)
	));

	it('takes watched films first, most recently watched first, then the unwatched ones', () => {
		const watchlist = [
			entry(1, '2026-01-01T00:00:00.000Z'),
			entry(2, '2026-01-06T00:00:00.000Z'),
			entry(3, '2026-01-03T00:00:00.000Z', { watchedAt: '2026-02-01T00:00:00.000Z' }),
			entry(4, '2026-01-04T00:00:00.000Z', { watchedAt: '2026-02-05T00:00:00.000Z' }),
			entry(5, '2026-01-05T00:00:00.000Z'),
		];

		const seeds = pickSeeds(watchlist, DAY);

		expect(seeds.slice(0, 2)).toEqual([
			{ filmId: 4, title: 'Film 4', watched: true },
			{ filmId: 3, title: 'Film 3', watched: true },
		]);
		expect(sorted(ids(seeds.slice(2)))).toEqual([1, 2, 5]);
		expect(seeds.slice(2).every(s => !s.watched)).toBe(true);
	});

	it('counts a watched-only film as watched', () => {
		const watchlist = [
			entry(1, '2026-01-05T00:00:00.000Z'),
			entry(2, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-01T00:00:00.000Z', watchedOnly: true }),
		];

		expect(pickSeeds(watchlist, DAY)).toEqual([
			{ filmId: 2, title: 'Film 2', watched: true },
			{ filmId: 1, title: 'Film 1', watched: false },
		]);
	});

	it('breaks watchedAt ties by filmId', () => {
		const watchlist = [
			entry(2, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-02-01T00:00:00.000Z' }),
			entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-02-01T00:00:00.000Z' }),
		];

		expect(ids(pickSeeds(watchlist, DAY))).toEqual([1, 2]);
	});

	it('returns every film when there are fewer than the maximum', () => {
		expect(pickSeeds([entry(1, '2026-01-01T00:00:00.000Z')], DAY)).toEqual([{ filmId: 1, title: 'Film 1', watched: false }]);
	});

	describe('with long lists', () => {
		it('splits the slots between watched and unwatched films, watched first', () => {
			const seeds = pickSeeds([...unwatched(30), ...watched(30)], DAY);

			expect(seeds).toHaveLength(MAX_SEEDS);
			expect(seeds.filter(s => s.watched)).toHaveLength(MAX_SEEDS - MAX_UNWATCHED_SEEDS);
			expect(seeds.filter(s => !s.watched)).toHaveLength(MAX_UNWATCHED_SEEDS);
			expect(seeds.slice(0, MAX_SEEDS - MAX_UNWATCHED_SEEDS).every(s => s.watched)).toBe(true);
			expect(ids(seeds).slice(0, 3)).toEqual([100, 101, 102]);
		});

		it('gives slots the watched films leave unused to unwatched films', () => {
			const seeds = pickSeeds([...watched(2), ...unwatched(30)], DAY);

			expect(seeds).toHaveLength(MAX_SEEDS);
			expect(seeds.filter(s => !s.watched)).toHaveLength(MAX_SEEDS - 2);
		});

		it('gives slots the unwatched films leave unused to watched films', () => {
			const seeds = pickSeeds([...watched(30), ...unwatched(3)], DAY);

			expect(seeds).toHaveLength(MAX_SEEDS);
			expect(seeds.filter(s => !s.watched)).toHaveLength(3);
			expect(ids(seeds).slice(0, 3)).toEqual([100, 101, 102]);
		});
	});

	describe('the unwatched sample', () => {
		const unwatchedIds = (seeds: SeedRef[]) => ids(seeds.filter(s => !s.watched));
		const list = unwatched(40);

		it('is the same all day, whatever order the list is in', () => {
			const first = unwatchedIds(pickSeeds(list, DAY));

			expect(unwatchedIds(pickSeeds([...list].reverse(), DAY))).toEqual(first);
			expect(unwatchedIds(pickSeeds(list, DAY))).toEqual(first);
		});

		it('changes from one day to the next', () => {
			expect(unwatchedIds(pickSeeds(list, '2026-11-09'))).not.toEqual(unwatchedIds(pickSeeds(list, DAY)));
		});

		it('reaches beyond the newest additions', () => {
			const newest = list.slice(0, MAX_UNWATCHED_SEEDS).map(e => e.filmId);

			expect(sorted(unwatchedIds(pickSeeds(list, DAY)))).not.toEqual(sorted(newest));
		});

		it('keeps its picks when a film that was not picked leaves the list', () => {
			const picked = unwatchedIds(pickSeeds(list, DAY));
			const notPicked = list.find(e => !picked.includes(e.filmId))!;

			expect(unwatchedIds(pickSeeds(list.filter(e => e !== notPicked), DAY))).toEqual(picked);
		});

		it('only drops a picked film that leaves the list, keeping the rest in order', () => {
			const picked = unwatchedIds(pickSeeds(list, DAY));
			const remaining = unwatchedIds(pickSeeds(list.filter(e => e.filmId !== picked[0]), DAY));

			expect(remaining.slice(0, picked.length - 1)).toEqual(picked.slice(1));
		});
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
		const films = Array.from({ length: MAX_SUGGESTIONS + 4 }, (_, i) => film(100 + i));

		expect(mergeSuggestions([{ seed: seed(1), films }], new Set())).toHaveLength(MAX_SUGGESTIONS);
		expect(mergeSuggestions([{ seed: seed(1), films }], new Set(), 3)).toHaveLength(3);
	});
});

describe('suggestionReason', () => {
	it('says watched for a single watched seed', () => {
		expect(suggestionReason({ film: film(10), seeds: [seed(1, true)] })).toBe('Because you watched Film 1');
	});

	it('says added for a single unwatched seed', () => {
		expect(suggestionReason({ film: film(10), seeds: [seed(1)] })).toBe('Because you added Film 1');
	});

	const list = (titles: string[]) => new Intl.ListFormat('en-AU', { style: 'long', type: 'conjunction' }).format(titles);

	it('counts and lists every seed, in seed order, for two or more', () => {
		expect(suggestionReason({ film: film(10), seeds: [seed(2), seed(1, true), seed(3)] })).toBe(
			`Similar to 3 of your films: ${list(['Film 2', 'Film 1', 'Film 3'])}`
		);
	});

	it('names every seed up to one past the title limit', () => {
		const seeds = [seed(1), seed(2), seed(3), seed(4)];

		expect(suggestionReason({ film: film(10), seeds })).toBe(
			`Similar to 4 of your films: ${list(['Film 1', 'Film 2', 'Film 3', 'Film 4'])}`
		);
	});

	it('names the first three and counts the rest beyond that', () => {
		const seeds = [seed(1), seed(2), seed(3), seed(4), seed(5), seed(6)];

		expect(suggestionReason({ film: film(10), seeds })).toBe(
			`Similar to 6 of your films: ${list(['Film 1', 'Film 2', 'Film 3', '3 more'])}`
		);
	});
});

const suggestionFilm = (title: string, release_year = '2000'): SuggestionFilm => ({ title, release_year, reason: '' });

const group = (dimension: 'plot' | 'aesthetic', films: string[], release_year = '2000'): SuggestionGroup => ({
	category: 'thematic',
	dimension,
	title: dimension,
	explanation: '',
	films: films.map(title => suggestionFilm(title, release_year)),
});

describe('isSameFilm', () => {
	it('matches the same title within a year either way', () => {
		expect(isSameFilm({ title: 'The Thing', year: 1982 }, { title: 'Thing', year: 1983 })).toBe(true);
	});

	it('keeps same-titled films decades apart distinct', () => {
		expect(isSameFilm({ title: 'The Thing', year: 1982 }, { title: 'The Thing', year: 2011 })).toBe(false);
	});

	it('matches on title alone when either year is missing', () => {
		expect(isSameFilm({ title: 'The Thing', year: null }, { title: 'The Thing', year: 2011 })).toBe(true);
	});
});

describe('themeCandidates', () => {
	it('flattens a seed\'s groups in display order, then each group\'s own order', () => {
		// Plot sorts before aesthetic, whatever order the groups arrive in.
		const groups = [group('aesthetic', ['A1', 'A2']), group('plot', ['P1', 'P2'])];

		const result = themeCandidates([{ seed: seed(1), groups }], []);

		expect(result.map(c => c.title)).toEqual(['P1', 'P2', 'A1', 'A2']);
	});

	it('counts a film repeated across one seed\'s groups once, at its earliest position', () => {
		const groups = [group('plot', ['P1', 'Shared']), group('aesthetic', ['Shared', 'A1'])];

		const result = themeCandidates([{ seed: seed(1), groups }], []);

		expect(result.map(c => c.title)).toEqual(['P1', 'Shared', 'A1']);
		expect(result[1].seeds).toEqual([seed(1)]);
	});

	it('ranks a film suggested for two seeds first, with both seeds', () => {
		const result = themeCandidates([
			{ seed: seed(1), groups: [group('plot', ['Only1', 'Shared'])] },
			{ seed: seed(2), groups: [group('plot', ['Only2', 'Shared'])] },
		], []);

		expect(result[0]).toEqual({ title: 'Shared', releaseYear: '2000', seeds: [seed(1), seed(2)] });
		expect(result.map(c => c.title)).toEqual(['Shared', 'Only1', 'Only2']);
	});

	it('sorts by position before seed order, so every seed is represented', () => {
		const longList = (prefix: string) => Array.from({ length: RESOLVE_LIMIT }, (_, i) => `${prefix}${i}`);

		const result = themeCandidates([
			{ seed: seed(1), groups: [group('plot', longList('A'))] },
			{ seed: seed(2), groups: [group('plot', longList('B'))] },
		], []);

		expect(result).toHaveLength(RESOLVE_LIMIT);
		expect(result.slice(0, 4).map(c => c.title)).toEqual(['A0', 'B0', 'A1', 'B1']);
		expect(result.filter(c => c.seeds[0].filmId === 2)).toHaveLength(RESOLVE_LIMIT / 2);
	});

	it('pre-filters films matching an exclusion by title and year', () => {
		const groups = [
			group('plot', ['The Thing'], '1983'),
			group('aesthetic', ['Solaris'], '2002'),
		];
		const otherSeed = { seed: seed(2), groups: [group('plot', ['Alien'], '1979')] };

		const result = themeCandidates([{ seed: seed(1), groups }, otherSeed], [
			{ title: 'The Thing', year: 1982 },
			{ title: 'Solaris', year: 1972 },
			{ title: 'Alien', year: null },
		]);

		expect(result.map(c => `${c.title} ${c.releaseYear}`)).toEqual(['Solaris 2002']);
	});

	it('respects the limit', () => {
		const groups = [group('plot', ['A', 'B', 'C', 'D'])];

		expect(themeCandidates([{ seed: seed(1), groups }], [], 2).map(c => c.title)).toEqual(['A', 'B']);
	});

	it('returns the same order for the same input', () => {
		const perSeed = [
			{ seed: seed(1), groups: [group('plot', ['A', 'B']), group('aesthetic', ['C'])] },
			{ seed: seed(2), groups: [group('plot', ['D', 'A'])] },
		];

		expect(themeCandidates(perSeed, [])).toEqual(themeCandidates(perSeed, []));
		expect(themeCandidates(perSeed, []).map(c => c.title)).toEqual(['A', 'D', 'B', 'C']);
	});
});

describe('chooseSources', () => {
	const seeds = [seed(1), seed(2), seed(3)];

	it('uses no cold seed when some seeds are saved', () => {
		expect(chooseSources(seeds, new Set([2]), 'ok')).toEqual({
			themeSeeds: [seed(2)],
			coldSeed: null,
			fallbackSeeds: [seed(1), seed(3)],
		});
	});

	it('generates for the first seed only when none is saved', () => {
		expect(chooseSources(seeds, new Set(), 'ok')).toEqual({
			themeSeeds: [],
			coldSeed: seed(1),
			fallbackSeeds: [seed(2), seed(3)],
		});
	});

	it('never generates when the saved lookup failed', () => {
		expect(chooseSources(seeds, new Set(), 'failed')).toEqual({
			themeSeeds: [],
			coldSeed: null,
			fallbackSeeds: seeds,
		});
	});

	it('falls back for only the first few unsaved seeds', () => {
		const many = Array.from({ length: MAX_SEEDS }, (_, i) => seed(i + 1));
		const { coldSeed, fallbackSeeds } = chooseSources(many, new Set(), 'failed');

		expect(coldSeed).toBeNull();
		expect(fallbackSeeds).toEqual(many.slice(0, MAX_FALLBACK_SEEDS));
	});

	it('falls nothing back when every seed is saved', () => {
		expect(chooseSources(seeds, new Set([1, 2, 3]), 'ok')).toEqual({
			themeSeeds: seeds,
			coldSeed: null,
			fallbackSeeds: [],
		});
	});
});

describe('resolvedToRecommended', () => {
	const today = new Date('2026-06-01T00:00:00.000Z');
	const match = (overrides: Partial<TmdbSearchResult> = {}): TmdbSearchResult => ({
		adult: false,
		id: 42,
		title: 'Found',
		poster_path: '/found.jpg',
		release_date: '1999-03-31',
		genre_ids: [878],
		vote_average: 8.2,
		vote_count: 25000,
		video: false,
		...overrides,
	} as TmdbSearchResult);

	it('maps an eligible result', () => {
		expect(resolvedToRecommended(match(), today)).toEqual({
			id: 42,
			title: 'Found',
			release_year: '1999',
			poster_path: '/found.jpg',
			vote_average: 8.2,
			vote_count: 25000,
		});
	});

	it.each([
		['no poster', { poster_path: undefined }],
		['a future release date', { release_date: '2027-01-01' }],
		['a TV movie', { genre_ids: [10770] }],
		['an adult film', { adult: true }],
	])('drops a result with %s', (_, overrides) => {
		expect(resolvedToRecommended(match(overrides), today)).toBeNull();
	});
});
