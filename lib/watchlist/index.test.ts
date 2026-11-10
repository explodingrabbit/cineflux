import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
	useWatchlist,
	getWatchlist,
	getWatchlistRecords,
	mergeIntoWatchlist,
	isInWatchlist,
	isWatched,
	addToWatchlist,
	removeFromWatchlist,
	replaceWatchlist,
	watchlistEntryFromSuggestion,
	clearWatchlist,
	markWatched,
	markUnwatched,
	setFilmTone,
	setFilmGenres,
	setFilmProviders,
	statusAfterBookmark,
	statusAfterEye,
	watchStatusOf,
	matchesSearchQuery,
	compareByQueueSort,
	formatRelativeDate,
	__resetWatchlistForTests,
	type WatchlistEntry,
	type FilmTone,
} from './index';

const STORAGE_KEY = 'cineflux:watchlist';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

beforeEach(() => {
	__resetWatchlistForTests();
	window.localStorage.clear();
});

afterEach(() => {
	cleanup();
});

describe('watchlist', () => {
	it('starts empty when nothing is stored', () => {
		expect(getWatchlist()).toEqual([]);
		const { result } = renderHook(() => useWatchlist());
		expect(result.current.watchlist).toEqual([]);
	});

	it('addToWatchlist adds a new entry', () => {
		addToWatchlist(entry(1));
		expect(getWatchlist()).toEqual([entry(1)]);
	});

	it('addToWatchlist is a no-op when the same filmId is already present', () => {
		addToWatchlist(entry(1, { title: 'Original' }));
		addToWatchlist(entry(1, { title: 'Duplicate attempt' }));

		const watchlist = getWatchlist();
		expect(watchlist).toHaveLength(1);
		expect(watchlist[0].title).toBe('Original');
	});

	it('removeFromWatchlist removes a matching entry and leaves others', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		removeFromWatchlist(1);

		expect(getWatchlist().map(e => e.filmId)).toEqual([2]);
	});

	it('removeFromWatchlist is a no-op for a filmId that is not present', () => {
		addToWatchlist(entry(1));

		removeFromWatchlist(999);

		expect(getWatchlist().map(e => e.filmId)).toEqual([1]);
	});

	describe('removal tombstones', () => {
		const tone: FilmTone = { energy: 1, impact: -1, world: -2, stimulus: 0, tone: -1, logic: 0, confidence: 'high' };

		it('removeFromWatchlist keeps the record as a tombstone, persisted, but hidden from the watchlist', () => {
			addToWatchlist(entry(1));

			const removed = removeFromWatchlist(1);

			expect(removed?.removedAt).toBeTruthy();
			expect(removed?.addedAt).toBe('2026-01-01T00:00:00.000Z');
			expect(getWatchlist()).toEqual([]);
			expect(getWatchlistRecords()).toEqual([removed]);
			expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual([removed]);
		});

		it('removeFromWatchlist returns null and does nothing for a film that is already removed', () => {
			addToWatchlist(entry(1));
			const removed = removeFromWatchlist(1);

			expect(removeFromWatchlist(1)).toBeNull();
			expect(getWatchlistRecords()).toEqual([removed]);
		});

		it('the hook never exposes tombstones, including from storage', () => {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify([
				entry(1),
				entry(2, { removedAt: '2026-02-01T00:00:00.000Z' }),
			]));

			const { result } = renderHook(() => useWatchlist());

			expect(result.current.watchlist.map(e => e.filmId)).toEqual([1]);
			expect(result.current.isInWatchlist(2)).toBe(false);
		});

		it('re-adding a removed film starts it unwatched, keeps removedAt and its tone, and takes the new addedAt', () => {
			addToWatchlist(entry(1, { tone }));
			markWatched(1);
			const removed = removeFromWatchlist(1)!;

			const readded = addToWatchlist(entry(1, { addedAt: '2099-01-01T00:00:00.000Z', title: 'Fresh title' }));

			expect(readded).toEqual({ ...entry(1, { tone }), addedAt: '2099-01-01T00:00:00.000Z', title: 'Fresh title', removedAt: removed.removedAt });
			expect(getWatchlist()).toEqual([readded]);
			expect(isWatched(1)).toBe(false);
		});

		it('re-adding drops a stale lastAddedAt along with watchedAt', () => {
			replaceWatchlist([entry(1, { lastAddedAt: '2026-01-05T00:00:00.000Z', removedAt: '2026-01-10T00:00:00.000Z' })]);

			const readded = addToWatchlist(entry(1, { addedAt: '2026-02-01T00:00:00.000Z' }));

			expect('lastAddedAt' in readded).toBe(false);
		});

		it('addToWatchlist returns the stored record unchanged when the film is already live', () => {
			const stored = addToWatchlist(entry(1, { tone }));

			expect(addToWatchlist(entry(1, { title: 'Other' }))).toBe(stored);
		});

		it('removing a film added on a device whose clock is ahead still removes it', () => {
			addToWatchlist(entry(1, { addedAt: '2999-01-01T00:00:00.000Z' }));

			const removed = removeFromWatchlist(1)!;

			expect(removed.removedAt).toBe('2999-01-01T00:00:00.001Z');
			expect(getWatchlist()).toEqual([]);
		});

		it('re-adding a film removed on a device whose clock is ahead still adds it', () => {
			replaceWatchlist([entry(1, { removedAt: '2999-01-01T00:00:00.000Z' })]);

			const readded = addToWatchlist(entry(1, { addedAt: '2026-02-01T00:00:00.000Z' }));

			expect(readded.addedAt).toBe('2999-01-01T00:00:00.001Z');
			expect(isInWatchlist(1)).toBe(true);
		});

		it('markWatched is a no-op on a removed film', () => {
			addToWatchlist(entry(1));
			removeFromWatchlist(1);

			expect(markWatched(1)).toBeNull();
			expect(getWatchlistRecords()[0].watchedAt).toBeUndefined();
		});

		it('replaceWatchlist keeps tombstones in storage but out of the watchlist', () => {
			const tombstone = entry(2, { removedAt: '2026-02-01T00:00:00.000Z' });

			replaceWatchlist([entry(1), tombstone]);

			expect(getWatchlist()).toEqual([entry(1)]);
			expect(getWatchlistRecords()).toEqual([entry(1), tombstone]);
		});

		it('clearWatchlist drops tombstones too', () => {
			addToWatchlist(entry(1));
			removeFromWatchlist(1);

			clearWatchlist();

			expect(getWatchlistRecords()).toEqual([]);
		});

		it('mergeIntoWatchlist applies a newer remote removal to a live local entry', () => {
			addToWatchlist(entry(1, { watchedAt: '2026-01-05T00:00:00.000Z' }));

			mergeIntoWatchlist(entry(1, { removedAt: '2026-02-01T00:00:00.000Z' }));

			expect(getWatchlist()).toEqual([]);
			expect(getWatchlistRecords()[0].removedAt).toBe('2026-02-01T00:00:00.000Z');
		});

		it('mergeIntoWatchlist does not undo a local re-add made after the remote removal', () => {
			replaceWatchlist([entry(1, { addedAt: '2026-03-01T00:00:00.000Z', removedAt: '2026-01-15T00:00:00.000Z' })]);

			mergeIntoWatchlist(entry(1, { removedAt: '2026-02-01T00:00:00.000Z' }));

			expect(getWatchlist()).toHaveLength(1);
		});
	});

	it('isInWatchlist reflects add/remove', () => {
		expect(isInWatchlist(1)).toBe(false);
		addToWatchlist(entry(1));
		expect(isInWatchlist(1)).toBe(true);
		removeFromWatchlist(1);
		expect(isInWatchlist(1)).toBe(false);
	});

	it('isWatched reflects markWatched/markUnwatched', () => {
		addToWatchlist(entry(1));
		expect(isWatched(1)).toBe(false);
		markWatched(1);
		expect(isWatched(1)).toBe(true);
		markUnwatched(1);
		expect(isWatched(1)).toBe(false);
	});

	it('isWatched is false for a filmId not on the watchlist', () => {
		expect(isWatched(404)).toBe(false);
	});

	it('the hook’s bound isInWatchlist matches the module function and updates reactively', () => {
		const { result } = renderHook(() => useWatchlist());
		expect(result.current.isInWatchlist(1)).toBe(false);

		act(() => {
			result.current.addToWatchlist(entry(1));
		});

		expect(result.current.isInWatchlist(1)).toBe(true);
		expect(isInWatchlist(1)).toBe(true);
	});

	it('replaceWatchlist wholesale-overwrites the list', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		replaceWatchlist([entry(3)]);

		expect(getWatchlist().map(e => e.filmId)).toEqual([3]);
	});

	it('clearWatchlist empties the list and persists the empty list', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		clearWatchlist();

		expect(getWatchlist()).toEqual([]);
		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored).toEqual([]);
	});

	it('hydrates from pre-existing localStorage content', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify([entry(5)]));

		expect(getWatchlist()).toEqual([entry(5)]);
	});

	it('degrades to an empty list when localStorage content is not valid JSON', () => {
		window.localStorage.setItem(STORAGE_KEY, 'not json');

		expect(getWatchlist()).toEqual([]);
	});

	it('degrades to an empty list when localStorage content is valid JSON but not an array', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ not: 'an array' }));

		expect(getWatchlist()).toEqual([]);
	});

	it('persists writes to localStorage', () => {
		addToWatchlist(entry(1));

		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored).toEqual([entry(1)]);
	});

	it('markWatched sets watchedAt on a matching entry and returns it', () => {
		addToWatchlist(entry(1));

		const updated = markWatched(1);

		expect(updated?.watchedAt).toBeTruthy();
		expect(getWatchlist()[0].watchedAt).toBe(updated?.watchedAt);
	});

	it('markWatched returns null and does nothing for a filmId not on the watchlist', () => {
		expect(markWatched(404)).toBeNull();
		expect(getWatchlist()).toEqual([]);
	});

	it('markUnwatched clears watchedAt and returns the updated entry', () => {
		addToWatchlist(entry(1));
		markWatched(1);

		const updated = markUnwatched(1);

		expect(updated?.watchedAt).toBeUndefined();
		expect(getWatchlist()[0]).toEqual(entry(1));
	});

	it('markUnwatched returns null and does nothing for a filmId not on the watchlist', () => {
		expect(markUnwatched(404)).toBeNull();
	});

	it('markWatched sets watchedOnly only when asked, and clears it otherwise', () => {
		addToWatchlist(entry(1));

		expect(markWatched(1, true)?.watchedOnly).toBe(true);
		expect(getWatchlist()[0].watchedOnly).toBe(true);

		expect('watchedOnly' in markWatched(1)!).toBe(false);
	});

	it('markUnwatched clears watchedOnly along with watchedAt', () => {
		addToWatchlist(entry(1));
		markWatched(1, true);

		const updated = markUnwatched(1);

		expect(updated).toEqual(entry(1));
		expect(getWatchlist()[0]).toEqual(entry(1));
	});

	it('watchStatusOf tells a queued-then-watched film from one saved straight as watched', () => {
		expect(watchStatusOf(entry(1))).toBe('toWatch');
		expect(watchStatusOf(entry(1, { watchedAt: '2026-01-02T00:00:00.000Z' }))).toBe('watched');
		expect(watchStatusOf(entry(1, { watchedAt: '2026-01-02T00:00:00.000Z', watchedOnly: true }))).toBe('watchedOnly');
	});

	it('the eye saves, watches or un-watches, and un-watching a never-queued film leaves the list', () => {
		expect(statusAfterEye(undefined)).toBe('watchedOnly');
		expect(statusAfterEye('toWatch')).toBe('watched');
		expect(statusAfterEye('watched')).toBe('toWatch');
		expect(statusAfterEye('watchedOnly')).toBeUndefined();
	});

	it('the bookmark removes a queued film and queues anything else', () => {
		expect(statusAfterBookmark('toWatch')).toBeUndefined();
		expect(statusAfterBookmark(undefined)).toBe('toWatch');
		expect(statusAfterBookmark('watched')).toBe('toWatch');
		expect(statusAfterBookmark('watchedOnly')).toBe('toWatch');
	});

	it('re-adding a removed watched-only film starts it as an ordinary queued film', () => {
		addToWatchlist(entry(1));
		markWatched(1, true);
		removeFromWatchlist(1);

		addToWatchlist(entry(1, { addedAt: '2026-03-01T00:00:00.000Z' }));

		const [record] = getWatchlistRecords();
		expect(record.watchedAt).toBeUndefined();
		expect(record.watchedOnly).toBeUndefined();
	});

	it('markUnwatched preserves fields other than watchedAt, e.g. tone', () => {
		const tone: WatchlistEntry['tone'] = {
			energy: 1, impact: -1, world: -2, stimulus: 0, tone: -1, logic: 0, confidence: 'high',
		};
		addToWatchlist(entry(1, { tone }));
		markWatched(1);

		const updated = markUnwatched(1);

		expect(updated?.tone).toEqual(tone);
		expect(getWatchlist()[0].tone).toEqual(tone);
	});

	it('setFilmTone sets tone on a matching entry and persists it', () => {
		const tone: FilmTone = {
			energy: 1, impact: -1, world: -2, stimulus: 0, tone: -1, logic: 0, confidence: 'high',
		};
		addToWatchlist(entry(1));

		setFilmTone(1, tone);

		expect(getWatchlist()[0].tone).toEqual(tone);
		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored[0].tone).toEqual(tone);
	});

	it('setFilmTone is a no-op for a filmId not on the watchlist', () => {
		addToWatchlist(entry(1));

		setFilmTone(404, {
			energy: 0, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'low',
		});

		expect(getWatchlist()).toEqual([entry(1)]);
	});

	it('setFilmGenres sets genres on a matching entry and persists them', () => {
		addToWatchlist(entry(1));

		setFilmGenres(1, ['Horror', 'Comedy']);

		expect(getWatchlist()[0].genres).toEqual(['Horror', 'Comedy']);
		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored[0].genres).toEqual(['Horror', 'Comedy']);
	});

	it('setFilmGenres is a no-op for a filmId not on the watchlist', () => {
		addToWatchlist(entry(1));

		setFilmGenres(404, ['Horror']);

		expect(getWatchlist()).toEqual([entry(1)]);
	});

	it('setFilmProviders sets providers/region/fetchedAt on a matching entry and persists them', () => {
		addToWatchlist(entry(1));

		setFilmProviders(1, [{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' }], 'AU', '2026-01-02T00:00:00.000Z');

		expect(getWatchlist()[0].providers).toEqual([{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' }]);
		expect(getWatchlist()[0].providersRegion).toBe('AU');
		expect(getWatchlist()[0].providersFetchedAt).toBe('2026-01-02T00:00:00.000Z');
		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored[0].providers).toEqual([{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' }]);
	});

	it('setFilmProviders is a no-op for a filmId not on the watchlist', () => {
		addToWatchlist(entry(1));

		setFilmProviders(404, [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }], 'AU', '2026-01-02T00:00:00.000Z');

		expect(getWatchlist()).toEqual([entry(1)]);
	});

	it('markWatched/markUnwatched never touch addedAt or other entries', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		markWatched(1);

		const watchlist = getWatchlist();
		expect(watchlist.find(e => e.filmId === 1)?.addedAt).toBe('2026-01-01T00:00:00.000Z');
		expect(watchlist.find(e => e.filmId === 2)).toEqual(entry(2));
	});

	it('the hook exposes bound markWatched/markUnwatched that update reactively', () => {
		const { result } = renderHook(() => useWatchlist());

		act(() => {
			result.current.addToWatchlist(entry(1));
		});
		expect(result.current.isWatched(1)).toBe(false);

		act(() => {
			result.current.markWatched(1);
		});

		expect(result.current.watchlist[0].watchedAt).toBeTruthy();
		expect(result.current.isWatched(1)).toBe(true);

		act(() => {
			result.current.markUnwatched(1);
		});

		expect(result.current.watchlist[0].watchedAt).toBeUndefined();
		expect(result.current.isWatched(1)).toBe(false);
	});

	it('shares state across independent useWatchlist() instances', () => {
		const a = renderHook(() => useWatchlist());
		const b = renderHook(() => useWatchlist());

		act(() => {
			a.result.current.addToWatchlist(entry(1));
		});

		expect(b.result.current.watchlist.map(e => e.filmId)).toEqual([1]);
	});
});

describe('watchlistEntryFromSuggestion', () => {
	it('maps a suggested film onto a bare, unwatched entry', () => {
		const entry = watchlistEntryFromSuggestion({ id: 603, title: 'The Matrix', release_year: '1999', poster_path: '/m.jpg' });

		expect(entry).toEqual({ filmId: 603, title: 'The Matrix', year: 1999, posterPath: '/m.jpg', addedAt: expect.any(String) });
	});

	it('falls back to null for a missing poster or unparseable year', () => {
		const entry = watchlistEntryFromSuggestion({ id: 1, title: 'Untitled', release_year: '' });

		expect(entry).toMatchObject({ year: null, posterPath: null });
	});
});

describe('search & sort', () => {
	describe('matchesSearchQuery', () => {
		it('matches everything for an empty or whitespace-only query', () => {
			expect(matchesSearchQuery(entry(1, { title: 'Heat' }), '')).toBe(true);
			expect(matchesSearchQuery(entry(1, { title: 'Heat' }), '   ')).toBe(true);
		});

		it('matches a title substring case-insensitively', () => {
			expect(matchesSearchQuery(entry(1, { title: 'Heat' }), 'hea')).toBe(true);
			expect(matchesSearchQuery(entry(1, { title: 'Heat' }), 'HEAT')).toBe(true);
		});

		it('matches a year substring', () => {
			expect(matchesSearchQuery(entry(1, { title: 'Heat', year: 1995 }), '199')).toBe(true);
		});

		it('is false when neither title nor year contains the query', () => {
			expect(matchesSearchQuery(entry(1, { title: 'Heat', year: 1995 }), 'inception')).toBe(false);
		});

		it('a null year never spuriously matches a nonempty query', () => {
			expect(matchesSearchQuery(entry(1, { title: 'Heat', year: null }), 'null')).toBe(false);
		});
	});

	describe('compareByQueueSort', () => {
		it('"added" sorts the more recently added entry first', () => {
			const older = entry(1, { addedAt: '2026-01-01T00:00:00.000Z' });
			const newer = entry(2, { addedAt: '2026-01-05T00:00:00.000Z' });
			expect(compareByQueueSort('added')(newer, older)).toBeLessThan(0);
			expect(compareByQueueSort('added')(older, newer)).toBeGreaterThan(0);
		});

		it('"addedAsc" sorts the earlier added entry first', () => {
			const older = entry(1, { addedAt: '2026-01-01T00:00:00.000Z' });
			const newer = entry(2, { addedAt: '2026-01-05T00:00:00.000Z' });
			expect(compareByQueueSort('addedAsc')(older, newer)).toBeLessThan(0);
			expect(compareByQueueSort('addedAsc')(newer, older)).toBeGreaterThan(0);
		});

		it('"title" sorts alphabetically, ignoring a leading "The "', () => {
			const theEvilDead = entry(1, { title: 'The Evil Dead' });
			const alien = entry(2, { title: 'Alien' });
			// "Evil Dead" < "Alien" is false alphabetically ("A" < "E"), so Alien
			// should sort first once "The " is ignored on the other entry.
			expect(compareByQueueSort('title')(theEvilDead, alien)).toBeGreaterThan(0);
			expect(compareByQueueSort('title')(alien, theEvilDead)).toBeLessThan(0);
		});

		it('"yearDesc" sorts newest year first', () => {
			const older = entry(1, { year: 1995 });
			const newer = entry(2, { year: 2020 });
			expect(compareByQueueSort('yearDesc')(newer, older)).toBeLessThan(0);
		});

		it('"yearAsc" sorts oldest year first', () => {
			const older = entry(1, { year: 1995 });
			const newer = entry(2, { year: 2020 });
			expect(compareByQueueSort('yearAsc')(older, newer)).toBeLessThan(0);
		});

		it('breaks a year tie by title', () => {
			const zebra = entry(1, { title: 'Zebra', year: 2000 });
			const alien = entry(2, { title: 'Alien', year: 2000 });
			expect(compareByQueueSort('yearDesc')(alien, zebra)).toBeLessThan(0);
			expect(compareByQueueSort('yearAsc')(alien, zebra)).toBeLessThan(0);
		});

		it('sorts a null year to the end regardless of direction', () => {
			const known = entry(1, { title: 'Alien', year: 2000 });
			const unknown = entry(2, { title: 'Zebra', year: null });
			expect(compareByQueueSort('yearDesc')(known, unknown)).toBeLessThan(0);
			expect(compareByQueueSort('yearAsc')(known, unknown)).toBeLessThan(0);
		});
	});

	describe('formatRelativeDate', () => {
		const now = new Date('2026-01-10T00:00:00.000Z');

		it('is "Today" for the same day', () => {
			expect(formatRelativeDate('2026-01-10T00:00:00.000Z', now)).toBe('Today');
		});

		it('is "Yesterday" for exactly one day ago', () => {
			expect(formatRelativeDate('2026-01-09T00:00:00.000Z', now)).toBe('Yesterday');
		});

		it('is "Nd ago" under a week', () => {
			expect(formatRelativeDate('2026-01-07T00:00:00.000Z', now)).toBe('3d ago');
		});

		it('is "Nwk ago" under two months', () => {
			expect(formatRelativeDate('2025-12-13T00:00:00.000Z', now)).toBe('4wk ago');
		});

		it('is "Nmo ago" at two months or more', () => {
			expect(formatRelativeDate('2025-09-10T00:00:00.000Z', now)).toBe('4mo ago');
		});
	});
});
