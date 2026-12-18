import { describe, expect, it } from 'vitest';
import type { WatchlistEntry } from '@/lib/watchlist';
import type { TmdbSearchResult } from '@/lib/film-search-match';
import { inDailyOrder } from '@/lib/daily-order';
import type { RecommendedFilm, SuggestionFilm, SuggestionGroup } from './types';
import {
	chooseSources,
	isSameFilm,
	MAX_FALLBACK_SEEDS,
	MAX_SEEDS,
	MAX_SUGGESTIONS,
	MAX_UNWATCHED_SEEDS,
	MAX_FALLBACK_SUGGESTIONS,
	MAX_WELL_KNOWN_SUGGESTIONS,
	MIN_THEMED_FOR_FALLBACK_CAP,
	mergeSuggestions,
	pickSeeds,
	resolvedToRecommended,
	RESOLVE_LIMIT,
	suggestionReason,
	themeCandidates,
	type MergeLimits,
	type SeedPool,
	type SeedRef,
	WELL_KNOWN_MIN_VOTES,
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

describe('pickSeeds', () => {
	const DAY = '2026-11-08';
	const ids = (seeds: SeedRef[]) => seeds.map(s => s.filmId);
	const sorted = (values: number[]) => [...values].sort((a, b) => a - b);
	const iso = (offsetDays: number) => new Date(Date.UTC(2026, 0, 1) + offsetDays * 86_400_000).toISOString();

	// Index 0 is the newest.
	const watched = (count: number) => Array.from({ length: count }, (_, i) => (
		entry(100 + i, iso(0), { watchedAt: iso(100 - i) })
	));
	const unwatched = (count: number) => Array.from({ length: count }, (_, i) => entry(200 + i, iso(100 - i)));

	it('takes watched films first, then unwatched ones', () => {
		const watchlist = [
			entry(1, iso(1)),
			entry(2, iso(2)),
			entry(3, iso(3), { watchedAt: iso(10) }),
			entry(4, iso(4), { watchedAt: iso(11) }),
			entry(5, iso(5)),
		];

		const seeds = pickSeeds(watchlist, DAY);

		expect(sorted(ids(seeds.slice(0, 2)))).toEqual([3, 4]);
		expect(seeds.slice(0, 2).every(s => s.watched)).toBe(true);
		expect(sorted(ids(seeds.slice(2)))).toEqual([1, 2, 5]);
		expect(seeds.slice(2).every(s => !s.watched)).toBe(true);
	});

	it('counts a watched-only film as watched', () => {
		const watchlist = [
			entry(1, iso(5)),
			entry(2, iso(1), { watchedAt: iso(1), watchedOnly: true }),
		];

		expect(pickSeeds(watchlist, DAY)).toEqual([
			{ filmId: 2, title: 'Film 2', watched: true },
			{ filmId: 1, title: 'Film 1', watched: false },
		]);
	});

	it('returns every film when there are fewer than the maximum', () => {
		expect(pickSeeds([entry(1, iso(1))], DAY)).toEqual([{ filmId: 1, title: 'Film 1', watched: false }]);
	});

	describe('with long lists', () => {
		it('splits the slots between watched and unwatched films, watched first', () => {
			const seeds = pickSeeds([...unwatched(30), ...watched(30)], DAY);

			expect(seeds).toHaveLength(MAX_SEEDS);
			expect(seeds.filter(s => s.watched)).toHaveLength(MAX_SEEDS - MAX_UNWATCHED_SEEDS);
			expect(seeds.filter(s => !s.watched)).toHaveLength(MAX_UNWATCHED_SEEDS);
			expect(seeds.slice(0, MAX_SEEDS - MAX_UNWATCHED_SEEDS).every(s => s.watched)).toBe(true);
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
		});
	});

	describe.each([
		['watched', watched(40), true],
		['unwatched', unwatched(40), false],
	])('the sample of %s films', (_kind, list, isWatched) => {
		const picks = (entries: WatchlistEntry[], day = DAY) => ids(pickSeeds(entries, day).filter(s => s.watched === isWatched));

		it('is the same all day, whatever order the list is in', () => {
			const first = picks(list);

			expect(picks([...list].reverse())).toEqual(first);
			expect(picks(list)).toEqual(first);
		});

		it('changes from one day to the next', () => {
			expect(picks(list, '2026-11-09')).not.toEqual(picks(list));
		});

		it('reaches beyond the newest films', () => {
			const picked = picks(list);
			const newest = list.slice(0, picked.length).map(e => e.filmId);

			expect(sorted(picked)).not.toEqual(sorted(newest));
		});

		it('keeps its picks when a film that was not picked leaves the list', () => {
			const picked = picks(list);
			const notPicked = list.find(e => !picked.includes(e.filmId))!;

			expect(picks(list.filter(e => e !== notPicked))).toEqual(picked);
		});

		it('only drops a picked film that leaves the list, keeping the rest in order', () => {
			const picked = picks(list);
			const remaining = picks(list.filter(e => e.filmId !== picked[0]));

			expect(remaining.slice(0, picked.length - 1)).toEqual(picked.slice(1));
		});
	});
});

describe('mergeSuggestions', () => {
	const DAY = '2026-11-08';
	const merge = (perSeed: SeedPool[], exclude: Set<number> = new Set(), limits: MergeLimits = {}) =>
		mergeSuggestions(perSeed, exclude, DAY, limits);
	const ids = (result: { film: RecommendedFilm }[]) => result.map(s => s.film.id);
	const sorted = (values: number[]) => [...values].sort((a, b) => a - b);
	const films = (start: number, count: number) => Array.from({ length: count }, (_, i) => film(start + i, 9 - i * 0.1, 5000));

	it('ranks a film recommended by more seeds first', () => {
		const result = merge([
			{ seed: seed(1), films: [film(10), film(20)] },
			{ seed: seed(2), films: [film(20)] },
		]);

		expect(ids(result)).toEqual([20, 10]);
		expect(result[0].seeds).toEqual([seed(1), seed(2)]);
	});

	describe('daily order', () => {
		const pool = [{ seed: seed(1), films: films(100, 10) }];
		const days = Array.from({ length: 20 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);

		it('orders equal seed counts the same way every time on the same day', () => {
			const reversed = [{ seed: seed(1), films: [...pool[0].films].reverse() }];

			expect(ids(merge(pool, new Set(), { maxPerSeed: Infinity }))).toEqual(
				ids(merge(reversed, new Set(), { maxPerSeed: Infinity }))
			);
		});

		it('orders them differently on other days', () => {
			const orders = new Set(days.map(day => ids(mergeSuggestions(pool, new Set(), day, { maxPerSeed: Infinity })).join()));

			expect(orders.size).toBeGreaterThan(1);
		});

		it('does not favour the better rated film', () => {
			const better = film(1, 9, 5000);
			const worse = film(2, 7, 1000);
			const firstOnEachDay = days.map(day => ids(mergeSuggestions(
				[{ seed: seed(1), films: [better, worse] }], new Set(), day, { maxPerSeed: Infinity }
			))[0]);

			expect(new Set(firstOnEachDay)).toEqual(new Set([1, 2]));
		});

		it('keeps the remaining films in the same order when others drop out', () => {
			const all = ids(merge(pool, new Set(), { maxPerSeed: Infinity }));
			const without = ids(merge(pool, new Set([all[2], all[5]]), { maxPerSeed: Infinity }));

			expect(without).toEqual(all.filter(id => id !== all[2] && id !== all[5]));
		});
	});

	describe('quality floor', () => {
		it('leaves out films below the floor, however many seeds recommend them', () => {
			const result = merge([
				{ seed: seed(1), films: [film(10, 5, 5000), film(11)] },
				{ seed: seed(2), films: [film(10, 5, 5000)] },
			]);

			expect(ids(result)).toEqual([11]);
		});

		it('weighs a handful of votes towards the average, so a high rating on few votes falls below it', () => {
			expect(ids(merge([{ seed: seed(1), films: [film(10, 9.5, 5), film(11)] }]))).toEqual([11]);
		});

		it('keeps a film exactly on the floor', () => {
			const target = film(10, 7, 1000);
			const rating = (1000 / 1300) * 7 + (300 / 1300) * 6.4;

			expect(ids(merge([{ seed: seed(1), films: [target] }], new Set(), { minRating: rating }))).toEqual([10]);
			expect(ids(merge([{ seed: seed(1), films: [target] }], new Set(), { minRating: rating + 0.01 }))).toEqual([]);
		});
	});

	describe('well-known cap', () => {
		const wellKnown = (start: number, count: number) => Array.from({ length: count }, (_, i) => film(start + i, 8, WELL_KNOWN_MIN_VOTES + 1000));
		const lesser = (start: number, count: number) => Array.from({ length: count }, (_, i) => film(start + i, 7, 2000));
		const isWellKnown = (id: number) => id < 200;

		it('keeps at most the cap of well-known films, and every other film', () => {
			const result = merge([{ seed: seed(1), films: [...wellKnown(100, 9), ...lesser(300, 6)] }], new Set(), { maxPerSeed: Infinity });

			expect(ids(result).filter(isWellKnown)).toHaveLength(MAX_WELL_KNOWN_SUGGESTIONS);
			expect(ids(result).filter(id => id >= 300)).toHaveLength(6);
		});

		it('leaves the row short rather than topping it up with more well-known films', () => {
			const result = merge([{ seed: seed(1), films: wellKnown(100, 9) }], new Set(), { maxPerSeed: Infinity });

			expect(result).toHaveLength(MAX_WELL_KNOWN_SUGGESTIONS);
		});

		it('treats a film on the vote threshold as not well known', () => {
			const onThreshold = Array.from({ length: 4 }, (_, i) => film(400 + i, 8, WELL_KNOWN_MIN_VOTES));
			const result = merge([{ seed: seed(1), films: onThreshold }], new Set(), { maxWellKnown: 0, maxPerSeed: Infinity });

			expect(result).toHaveLength(4);
		});

		it('counts a film several seeds share', () => {
			const [shared] = wellKnown(100, 1);
			const result = merge([
				{ seed: seed(1), films: [shared, ...wellKnown(101, 3)] },
				{ seed: seed(2), films: [shared] },
			], new Set(), { maxWellKnown: 2, maxPerSeed: Infinity });

			expect(result).toHaveLength(2);
			expect(ids(result)).toContain(100);
		});

		it('does not use up a seed\'s places on well-known films that are cut', () => {
			const result = merge([
				{ seed: seed(1), films: [...wellKnown(100, 3), ...lesser(300, 4)] },
			], new Set(), { maxWellKnown: 0, maxPerSeed: 3 });

			expect(result).toHaveLength(3);
			expect(ids(result).every(id => id >= 300)).toBe(true);
		});
	});

	it('excludes ids already on the watchlist', () => {
		const result = merge([{ seed: seed(1), films: [film(2), film(10), film(3)] }], new Set([1, 2, 3]));

		expect(ids(result)).toEqual([10]);
	});

	it('respects the limit', () => {
		const many = Array.from({ length: MAX_SUGGESTIONS + 4 }, (_, i) => film(100 + i));

		expect(merge([{ seed: seed(1), films: many }], new Set(), { maxPerSeed: Infinity })).toHaveLength(MAX_SUGGESTIONS);
		expect(merge([{ seed: seed(1), films: many }], new Set(), { limit: 3, maxPerSeed: Infinity })).toHaveLength(3);
	});

	describe('per-seed limit', () => {
		it('limits the films one seed accounts for alone, keeping the first in the day\'s order', () => {
			const pool = films(100, 8);
			const result = merge([{ seed: seed(1), films: pool }], new Set(), { maxPerSeed: 3 });

			expect(ids(result)).toEqual(inDailyOrder(pool, DAY, f => String(f.id)).slice(0, 3).map(f => f.id));
		});

		it('applies to each seed separately', () => {
			const result = merge([
				{ seed: seed(1), films: films(100, 5) },
				{ seed: seed(2), films: films(200, 5) },
			], new Set(), { maxPerSeed: 2, minThemed: 0 });

			expect(result.filter(s => s.film.id < 200)).toHaveLength(2);
			expect(result.filter(s => s.film.id >= 200)).toHaveLength(2);
		});

		it('never cuts a film that several seeds share', () => {
			const shared = film(300);
			const result = merge([
				{ seed: seed(1), films: [...films(100, 4), shared] },
				{ seed: seed(2), films: [shared] },
			], new Set(), { maxPerSeed: 2 });

			expect(ids(result)).toContain(300);
			expect(result.find(s => s.film.id === 300)?.seeds).toEqual([seed(1), seed(2)]);
			expect(ids(result)).toHaveLength(3);
		});

		it('does not count a film another seed shares against its own seed', () => {
			const shared = film(300);
			const result = merge([
				{ seed: seed(1), films: [shared, ...films(100, 2)] },
				{ seed: seed(2), films: [shared] },
			], new Set(), { maxPerSeed: 2 });

			expect(sorted(ids(result))).toEqual([100, 101, 300]);
		});

		it('limits TMDB fallback films per seed too', () => {
			const result = merge([{ seed: seed(1), films: films(100, 6), fallback: true }], new Set(), { maxPerSeed: 4 });

			expect(result).toHaveLength(4);
		});

		it('lifts the fallback cap when the limit leaves too few thematic films', () => {
			const result = merge([
				{ seed: seed(1), films: films(100, 10) },
				{ seed: seed(2), films: films(200, 4), fallback: true },
				{ seed: seed(3), films: films(300, 4), fallback: true },
			], new Set(), { maxPerSeed: 4, maxFallback: 2, minThemed: 5 });

			expect(result).toHaveLength(12);
		});

		it('keeps the fallback cap when enough thematic films survive the limit', () => {
			const result = merge([
				{ seed: seed(1), films: films(100, 4) },
				{ seed: seed(2), films: films(200, 4) },
				{ seed: seed(3), films: films(300, 4), fallback: true },
			], new Set(), { maxPerSeed: 4, maxFallback: 2, minThemed: 5 });

			expect(result).toHaveLength(10);
		});
	});

	describe('TMDB fallback cap', () => {
		const fallbackFilms = Array.from({ length: MAX_FALLBACK_SUGGESTIONS + 3 }, (_, i) => film(100 + i));
		const themedFilms = (count: number) => Array.from({ length: count }, (_, i) => film(200 + i));
		const themedIds = (count: number) => themedFilms(count).map(f => f.id);

		it('limits films only TMDB recommends once enough thematic films are available', () => {
			const result = merge([
				{ seed: seed(1), films: themedFilms(MIN_THEMED_FOR_FALLBACK_CAP) },
				{ seed: seed(2), films: fallbackFilms, fallback: true },
			], new Set(), { maxPerSeed: Infinity });

			expect(sorted(ids(result).filter(id => id >= 200))).toEqual(themedIds(MIN_THEMED_FOR_FALLBACK_CAP));
			expect(ids(result).filter(id => id < 200)).toHaveLength(MAX_FALLBACK_SUGGESTIONS);
		});

		it('lifts the cap below the thematic minimum', () => {
			const result = merge([
				{ seed: seed(1), films: themedFilms(MIN_THEMED_FOR_FALLBACK_CAP - 1) },
				{ seed: seed(2), films: fallbackFilms, fallback: true },
			], new Set(), { maxPerSeed: Infinity });

			expect(result).toHaveLength(MIN_THEMED_FOR_FALLBACK_CAP - 1 + fallbackFilms.length);
		});

		it('lifts the cap with no thematic films, still honouring the row limit', () => {
			const many = Array.from({ length: MAX_SUGGESTIONS + 5 }, (_, i) => film(100 + i));

			expect(
				merge([{ seed: seed(1), films: many, fallback: true }], new Set(), { maxPerSeed: Infinity })
			).toHaveLength(MAX_SUGGESTIONS);
		});

		it('counts thematic films after exclusions', () => {
			const result = merge([
				{ seed: seed(1), films: themedFilms(MIN_THEMED_FOR_FALLBACK_CAP) },
				{ seed: seed(2), films: fallbackFilms, fallback: true },
			], new Set([200]), { maxPerSeed: Infinity });

			expect(result).toHaveLength(MIN_THEMED_FOR_FALLBACK_CAP - 1 + fallbackFilms.length);
		});

		it('keeps every thematic film past the fallback cap', () => {
			const result = merge([
				{ seed: seed(1), films: themedFilms(4) },
				{ seed: seed(2), films: fallbackFilms, fallback: true },
			], new Set(), { maxFallback: 2, minThemed: 4 });

			expect(result.filter(s => s.film.id >= 200)).toHaveLength(4);
			expect(result.filter(s => s.film.id < 200)).toHaveLength(2);
		});

		it('skips fallback films over the cap rather than stopping at them', () => {
			const result = merge([
				{ seed: seed(1), films: [film(1), film(2), film(3)], fallback: true },
				{ seed: seed(2), films: [film(4)] },
			], new Set(), { maxFallback: 1, minThemed: 1 });

			expect(result).toHaveLength(2);
			expect(ids(result)).toContain(4);
		});

		it('does not count a film a thematic pool also suggests', () => {
			const result = merge([
				{ seed: seed(1), films: [film(10), film(11)], fallback: true },
				{ seed: seed(2), films: [film(11)] },
			], new Set(), { maxFallback: 0, minThemed: 1 });

			expect(ids(result)).toEqual([11]);
			expect(result[0].seeds).toEqual([seed(1), seed(2)]);
		});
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
	const DAY = '2026-11-08';
	const titles = (candidates: { title: string }[]) => candidates.map(c => c.title);

	it('lists every title from every group of a seed', () => {
		const groups = [group('aesthetic', ['A1', 'A2']), group('plot', ['P1', 'P2'])];

		const result = themeCandidates([{ seed: seed(1), groups }], [], DAY);

		expect([...titles(result)].sort()).toEqual(['A1', 'A2', 'P1', 'P2']);
	});

	it('counts a film repeated across one seed\'s groups once', () => {
		const groups = [group('plot', ['P1', 'Shared']), group('aesthetic', ['Shared', 'A1'])];

		const result = themeCandidates([{ seed: seed(1), groups }], [], DAY);

		expect([...titles(result)].sort()).toEqual(['A1', 'P1', 'Shared']);
		expect(result.find(c => c.title === 'Shared')!.seeds).toEqual([seed(1)]);
	});

	it('ranks a film suggested for two seeds first, with both seeds', () => {
		const result = themeCandidates([
			{ seed: seed(1), groups: [group('plot', ['Only1', 'Shared'])] },
			{ seed: seed(2), groups: [group('plot', ['Only2', 'Shared'])] },
		], [], DAY);

		expect(result[0]).toEqual({ title: 'Shared', releaseYear: '2000', seeds: [seed(1), seed(2)] });
		expect([...titles(result.slice(1))].sort()).toEqual(['Only1', 'Only2']);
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
		], DAY);

		expect(result.map(c => `${c.title} ${c.releaseYear}`)).toEqual(['Solaris 2002']);
	});

	it('respects the limit', () => {
		const groups = [group('plot', ['A', 'B', 'C', 'D'])];

		expect(themeCandidates([{ seed: seed(1), groups }], [], DAY, 2)).toHaveLength(2);
	});

	describe('the order among equally ranked titles', () => {
		const names = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
		const perSeed = [
			{ seed: seed(1), groups: [group('plot', names('A', 30))] },
			{ seed: seed(2), groups: [group('plot', names('B', 30))] },
		];

		it('is the same all day, whatever order the groups and seeds come in', () => {
			const first = themeCandidates(perSeed, [], DAY);

			expect(themeCandidates(perSeed, [], DAY)).toEqual(first);
			expect(titles(themeCandidates([...perSeed].reverse(), [], DAY))).toEqual(titles(first));
		});

		it('changes from one day to the next', () => {
			expect(titles(themeCandidates(perSeed, [], '2026-11-09'))).not.toEqual(titles(themeCandidates(perSeed, [], DAY)));
		});

		it('does not favour the titles the AI listed first', () => {
			const picked = titles(themeCandidates(perSeed, [], DAY));
			const listedFirst = [...names('A', RESOLVE_LIMIT / 2), ...names('B', RESOLVE_LIMIT / 2)];

			expect([...picked].sort()).not.toEqual([...listedFirst].sort());
		});

		it('keeps its picks when a title that missed the cut is dropped', () => {
			const picked = titles(themeCandidates(perSeed, [], DAY));
			const missed = names('A', 30).find(name => !picked.includes(name))!;
			const without = [
				{ seed: seed(1), groups: [group('plot', names('A', 30).filter(name => name !== missed))] },
				perSeed[1],
			];

			expect(titles(themeCandidates(without, [], DAY))).toEqual(picked);
		});
	});
});

describe('chooseSources', () => {
	const seeds = [seed(1), seed(2), seed(3)];

	it('uses no cold seed when some seeds are saved', () => {
		expect(chooseSources(seeds, new Set([2]), 'ok')).toEqual({
			coldSeed: null,
			fallbackSeeds: [seed(1), seed(3)],
		});
	});

	it('generates for the first seed only when none is saved', () => {
		expect(chooseSources(seeds, new Set(), 'ok')).toEqual({
			coldSeed: seed(1),
			fallbackSeeds: [seed(2), seed(3)],
		});
	});

	it('never generates when the saved lookup failed', () => {
		expect(chooseSources(seeds, new Set(), 'failed')).toEqual({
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
