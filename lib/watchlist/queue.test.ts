import { describe, expect, it } from 'vitest';
import { countQueued, deriveWatchlistQueue, FEW_UNWATCHED_MAX, hasFewUnwatched, isQueued } from './queue';
import { EMPTY_MOOD_FILTER, type MoodFilter, type WatchlistEntry } from './index';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

describe('isQueued', () => {
	it('queues an unwatched entry, held or not', () => {
		expect(isQueued(entry(1), new Set())).toBe(true);
		expect(isQueued(entry(1), new Set([1]))).toBe(true);
	});

	it('queues a watched entry only while it is held', () => {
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

	it('also counts watched entries that are held', () => {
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

describe('deriveWatchlistQueue', () => {
	it('splits unwatched from watched, and counts filter matches', () => {
		const watchlist = [entry(1), entry(2, { watchedAt: '2026-01-02T00:00:00.000Z' })];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'best', new Set());

		expect(result.matchCount).toBe(2);
		expect(result.hiddenCount).toBe(0);
		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
		expect(result.watched.map(e => e.filmId)).toEqual([2]);
	});

	it('keeps a pending-watched entry in the queue instead of Watched', () => {
		const watchlist = [entry(1, { watchedAt: '2026-01-02T00:00:00.000Z' })];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'best', new Set([1]));

		expect(result.queueBeforeSearch.map(e => e.filmId)).toEqual([1]);
		expect(result.watched).toEqual([]);
	});

	it('sorts Watched by most-recently-watched when no filter is active', () => {
		const watchlist = [
			entry(1, { watchedAt: '2026-01-01T00:00:00.000Z' }),
			entry(2, { watchedAt: '2026-01-03T00:00:00.000Z' }),
		];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'best', new Set());

		expect(result.watched.map(e => e.filmId)).toEqual([2, 1]);
	});

	it('narrows the queue by search query without touching Watched', () => {
		const watchlist = [
			entry(1, { title: 'Alien' }),
			entry(2, { title: 'Predator' }),
			entry(3, { title: 'Alien', watchedAt: '2026-01-01T00:00:00.000Z' }),
		];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], 'alien', 'best', new Set());

		expect(result.queue.map(e => e.filmId)).toEqual([1]);
		expect(result.watched.map(e => e.filmId)).toEqual([3]);
	});

	it('excludes genre-filtered-out entries and reports how many are hidden', () => {
		const watchlist = [
			entry(1, { genres: ['Horror'] }),
			entry(2, { genres: ['Comedy'] }),
		];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, ['Horror'], '', 'best', new Set());

		expect(result.matchCount).toBe(1);
		expect(result.hiddenCount).toBe(1);
		expect(result.queue.map(e => e.filmId)).toEqual([1]);
	});

	it('only groups into full/partial mood matches once 2+ axes are picked under "Best match"', () => {
		const watchlist = [
			entry(1, { tone: { energy: 1, impact: 1, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' } }),
			entry(2, { tone: { energy: 1, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' } }),
		];
		const filter: MoodFilter = { ...EMPTY_MOOD_FILTER, energy: 1, impact: 1 };

		const grouped = deriveWatchlistQueue(watchlist, filter, [], '', 'best', new Set());
		expect(grouped.hasGroupedMoodMatches).toBe(true);
		expect(grouped.queueFull.map(e => e.filmId)).toEqual([1]);
		expect(grouped.queuePartial.map(e => e.filmId)).toEqual([2]);

		const oneAxisFilter: MoodFilter = { ...EMPTY_MOOD_FILTER, energy: 1 };
		const oneAxis = deriveWatchlistQueue(watchlist, oneAxisFilter, [], '', 'best', new Set());
		expect(oneAxis.hasGroupedMoodMatches).toBe(false);
		expect(oneAxis.queueFull).toEqual([]);
		expect(oneAxis.queuePartial).toEqual([]);

		const notBestSort = deriveWatchlistQueue(watchlist, filter, [], '', 'title', new Set());
		expect(notBestSort.hasGroupedMoodMatches).toBe(false);
	});

	it('sorts the queue by the picked mode once sort strays from "Best match"', () => {
		const watchlist = [entry(2, { title: 'Beta' }), entry(1, { title: 'Alpha' })];
		const result = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'title', new Set());

		expect(result.queue.map(e => e.filmId)).toEqual([1, 2]);
	});

	it('excludes provider-filtered-out entries only once the provider filter is enabled', () => {
		const netflix = { id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' as const };
		const watchlist = [
			entry(1, { providers: [netflix] }),
			entry(2),
		];

		const off = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'best', new Set(), { enabled: false, ids: [8] });
		expect(off.matchCount).toBe(2);

		const on = deriveWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], '', 'best', new Set(), { enabled: true, ids: [8] });
		expect(on.matchCount).toBe(1);
		expect(on.queue.map(e => e.filmId)).toEqual([1]);
	});
});
