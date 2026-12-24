import { describe, expect, it } from 'vitest';
import { inDailyOrder } from '@/lib/daily-order';
import {
	countQueued,
	deriveFilteredWatchlistQueue,
	deriveFilterOptionCounts,
	deriveSearchedSortedQueue,
	FEW_UNWATCHED_MAX,
	groupByUpvotes,
	hasFewUnwatched,
	isQueued,
} from './queue';
import type { FilmTone } from '@/lib/tone';
import { NO_FILTERS, QUEUE_SORT_OPTIONS, type WatchlistEntry, type WatchlistFilters } from './index';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

describe('isQueued', () => {
	it('queues an unwatched entry, just watched or not', () => {
		expect(isQueued(entry(1), new Set())).toBe(true);
		expect(isQueued(entry(1), new Set([1]))).toBe(true);
	});

	it('queues a watched entry only while it is just watched', () => {
		const watched = entry(1, { watchedAt: '2026-01-02T00:00:00.000Z' });

		expect(isQueued(watched, new Set([1]))).toBe(true);
		expect(isQueued(watched, new Set([2]))).toBe(false);
	});
});

describe('countQueued', () => {
	const watchlist = [entry(1), entry(2, { watchedAt: '2026-01-02T00:00:00.000Z' }), entry(3, { watchedAt: '2026-01-02T00:00:00.000Z' })];

	it('counts unwatched entries', () => {
		expect(countQueued(watchlist)).toBe(1);
	});

	it('also counts entries that are just watched', () => {
		expect(countQueued(watchlist, new Set([2]))).toBe(2);
	});
});

describe('hasFewUnwatched', () => {
	const list = (unwatched: number, watched = 0): WatchlistEntry[] =>
		Array.from({ length: unwatched + watched }, (_, i) =>
			entry(i + 1, i >= unwatched ? { watchedAt: '2026-01-02T00:00:00.000Z' } : {}));

	it('is false for an empty list', () => {
		expect(hasFewUnwatched(list(0))).toBe(false);
	});

	it('is true from one unwatched film up to the threshold', () => {
		expect(hasFewUnwatched(list(1))).toBe(true);
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX))).toBe(true);
	});

	it('is false past the threshold', () => {
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX + 1))).toBe(false);
	});

	it('ignores watched films, however many', () => {
		expect(hasFewUnwatched(list(3, 17))).toBe(true);
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX + 1, 2))).toBe(false);
	});

	it('is true for a list that is all watched', () => {
		expect(hasFewUnwatched(list(0, 4))).toBe(true);
	});
});

describe('deriveFilteredWatchlistQueue', () => {
	it('queues only unwatched entries', () => {
		const watchlist = [entry(1), entry(2, { watchedAt: '2026-01-02T00:00:00.000Z' })];
		const result = deriveFilteredWatchlistQueue(watchlist, NO_FILTERS, new Set());

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
	});

	it('keeps a just-watched entry in the queue', () => {
		const watchlist = [entry(1, { watchedAt: '2026-01-02T00:00:00.000Z' })];
		const result = deriveFilteredWatchlistQueue(watchlist, NO_FILTERS, new Set([1]));

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
	});

	it('ranks by mood strength first, then by how many picked genres match', () => {
		const tone = (energy: number) => ({ energy, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' as const });
		const watchlist = [
			entry(1, { tone: tone(1), genres: ['Horror', 'Comedy'] }),
			entry(2, { tone: tone(2), genres: ['Horror'] }),
			entry(3, { tone: tone(1), genres: ['Horror'] }),
		];
		const filters = { ...NO_FILTERS, mood: { ...NO_FILTERS.mood, energy: 1 as const }, genre: ['Horror', 'Comedy'] };

		const result = deriveFilteredWatchlistQueue(watchlist, filters, new Set());

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([2, 1, 3]);
	});

	it('lists equal matches newest first', () => {
		const added = (day: number) => ({ addedAt: `2026-01-0${day}T00:00:00.000Z` });
		const watchlist = [
			entry(1, { ...added(1), genres: ['Horror'] }),
			entry(2, { ...added(3), genres: ['Horror'] }),
			entry(3, { ...added(2), genres: ['Horror', 'Comedy'] }),
			entry(4, { ...added(4), genres: ['Comedy'] }),
		];

		const result = deriveFilteredWatchlistQueue(watchlist, { ...NO_FILTERS, genre: ['Horror', 'Comedy'] }, new Set());

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([3, 4, 2, 1]);
	});

	it('lists films with no mood score newest first', () => {
		const watchlist = [
			entry(1, { addedAt: '2026-01-01T00:00:00.000Z' }),
			entry(2, { addedAt: '2026-01-03T00:00:00.000Z' }),
			entry(3, { addedAt: '2026-01-02T00:00:00.000Z' }),
		];
		const filters = { ...NO_FILTERS, mood: { ...NO_FILTERS.mood, energy: 1 as const } };

		const result = deriveFilteredWatchlistQueue(watchlist, filters, new Set());

		expect(result.unscoredQueue.map(e => e.filmId)).toEqual([2, 3, 1]);
	});

	it('excludes genre-filtered-out entries', () => {
		const watchlist = [
			entry(1, { genres: ['Horror'] }),
			entry(2, { genres: ['Comedy'] }),
		];
		const result = deriveFilteredWatchlistQueue(watchlist, { ...NO_FILTERS, genre: ['Horror'] }, new Set());

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
	});

	it('excludes provider-filtered-out entries only once the provider filter is enabled', () => {
		const netflix = { id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' as const };
		const watchlist = [
			entry(1, { providers: [netflix] }),
			entry(2),
		];

		const off = deriveFilteredWatchlistQueue(watchlist, { ...NO_FILTERS, provider: { enabled: false, ids: [8] } }, new Set());
		expect(off.queueBeforeSearch).toHaveLength(2);

		const on = deriveFilteredWatchlistQueue(watchlist, { ...NO_FILTERS, provider: { enabled: true, ids: [8] } }, new Set());
		expect(on.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
	});
});

describe('deriveSearchedSortedQueue', () => {
	it('narrows the queue by search query', () => {
		const queue = [entry(1, { title: 'Alien' }), entry(2, { title: 'Predator' })];

		expect(deriveSearchedSortedQueue(queue, 'alien', 'best').map(e => e.filmId)).toEqual([1]);
	});

	it('keeps the given order under "Best match"', () => {
		const queue = [entry(2, { title: 'Beta' }), entry(1, { title: 'Alpha' })];

		expect(deriveSearchedSortedQueue(queue, '', 'best').map(e => e.filmId)).toEqual([2, 1]);
	});

	it('sorts by the picked mode once sort strays from "Best match"', () => {
		const queue = [entry(2, { title: 'Beta' }), entry(1, { title: 'Alpha' })];

		expect(deriveSearchedSortedQueue(queue, '', 'title').map(e => e.filmId)).toEqual([1, 2]);
	});

	describe('"Shuffled"', () => {
		const queue = Array.from({ length: 12 }, (_, i) => entry(i + 1));
		const shuffled = (list: WatchlistEntry[], seed: string) => deriveSearchedSortedQueue(list, '', 'shuffled', seed).map(e => e.filmId);

		it('gives the same order for the same seed, whatever order the queue is in', () => {
			expect(shuffled([...queue].reverse(), 'abc:2026-12-19')).toEqual(shuffled(queue, 'abc:2026-12-19'));
		});

		it('gives a different order for a different seed', () => {
			expect(shuffled(queue, 'abc:2026-12-20')).not.toEqual(shuffled(queue, 'abc:2026-12-19'));
			expect(shuffled(queue, 'xyz:2026-12-19')).not.toEqual(shuffled(queue, 'abc:2026-12-19'));
		});

		it('keeps the rest in the same order when a film is removed', () => {
			const full = shuffled(queue, 'abc:2026-12-19');
			const removed = full[4];

			expect(shuffled(queue.filter(e => e.filmId !== removed), 'abc:2026-12-19')).toEqual(full.filter(id => id !== removed));
		});

		it('ranks films by their ID under the seed', () => {
			expect(shuffled(queue, 'abc:2026-12-19')).toEqual(inDailyOrder(queue.map(e => e.filmId), 'abc:2026-12-19', String));
		});
	});
});

const tone = (energy: number): FilmTone => ({
	energy, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high',
});
const watched = '2026-01-02T00:00:00.000Z';

describe('deriveFilteredWatchlistQueue unscored queue', () => {
	it('lists queued, unscored entries within the genre filter', () => {
		const watchlist = [
			entry(1, { genres: ['Drama'] }),
			entry(2, { genres: ['Comedy'] }),
			entry(3, { genres: ['Drama'], watchedAt: watched }),
			entry(4, { tone: tone(1), genres: ['Drama'] }),
		];
		const filters: WatchlistFilters = { ...NO_FILTERS, mood: { ...NO_FILTERS.mood, energy: 1 }, genre: ['Drama'] };
		const result = deriveFilteredWatchlistQueue(watchlist, filters, new Set());

		expect(result.unscoredQueue.map(e => e.filmId)).toEqual([1]);
		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([4]);
	});
});

describe('deriveFilterOptionCounts', () => {
	const netflix = { id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' as const };

	it('counts only queued entries for every option', () => {
		const watchlist = [
			entry(1, { tone: tone(1), genres: ['Drama'], providers: [netflix] }),
			entry(2, { tone: tone(-1), genres: ['Comedy'] }),
			entry(3, { tone: tone(1), genres: ['Drama'], providers: [netflix], watchedAt: watched }),
		];
		const counts = deriveFilterOptionCounts(watchlist, new Set());

		expect(counts.mood.energy).toEqual({ negative: 1, positive: 1 });
		expect(counts.genre).toEqual([
			{ name: 'Drama', count: 1 },
			{ name: 'Comedy', count: 1 },
		]);
		expect(counts.provider.map(p => [p.name, p.count])).toEqual([['Netflix', 1]]);
	});

	it('counts a just-watched entry, since it stays in the queue', () => {
		const watchlist = [entry(1, { tone: tone(1), watchedAt: watched })];

		expect(deriveFilterOptionCounts(watchlist, new Set([1])).mood.energy.positive).toBe(1);
	});

	it('keeps a genre or provider whose films are all watched, at 0', () => {
		const watchlist = [entry(1, { genres: ['Drama'], providers: [netflix], watchedAt: watched })];
		const counts = deriveFilterOptionCounts(watchlist, new Set());

		expect(counts.genre).toEqual([{ name: 'Drama', count: 0 }]);
		expect(counts.provider.map(p => [p.name, p.count])).toEqual([['Netflix', 0]]);
	});
});

describe('groupByUpvotes', () => {
	const ids = (list: WatchlistEntry[]) => list.map(e => e.filmId);
	const queue = Array.from({ length: 8 }, (_, i) => entry(i + 1, {
		title: `Film ${String.fromCharCode(72 - i)}`,
		year: 2000 + ((i * 3) % 8),
		runtime: 90 + ((i * 5) % 8),
		addedAt: `2026-01-0${(i % 8) + 1}T00:00:00.000Z`,
	}));
	const upvotes = { 2: { count: 1 }, 5: { count: 3 }, 7: { count: 1 }, 8: { count: 2 } };

	it.each(QUEUE_SORT_OPTIONS.map(option => option.id))('puts upvoted films first, most first, ties and the rest in the "%s" order', sortMode => {
		const sorted = deriveSearchedSortedQueue(queue, '', sortMode, 'seed');
		const { upvoted, rest } = groupByUpvotes(sorted, upvotes);

		const tied = ids(sorted).filter(id => id === 2 || id === 7);
		expect(ids(upvoted)).toEqual([5, 8, ...tied]);
		expect(ids(rest)).toEqual(ids(sorted).filter(id => !(id in upvotes)));
	});

	it('groups only what the search leaves', () => {
		const searched = deriveSearchedSortedQueue(queue, 'Film D', 'title');

		expect(groupByUpvotes(searched, upvotes)).toEqual({ upvoted: [queue[4]], rest: [] });
	});

	it('leaves the upvoted part empty when nothing is upvoted, and the rest empty when everything is', () => {
		expect(groupByUpvotes(queue, {})).toEqual({ upvoted: [], rest: queue });
		expect(groupByUpvotes(queue.slice(4, 5), upvotes)).toEqual({ upvoted: [queue[4]], rest: [] });
	});

	it('counts a film left with no upvotes among the rest', () => {
		expect(ids(groupByUpvotes(queue.slice(0, 2), { 2: { count: 0 } }).upvoted)).toEqual([]);
	});
});
