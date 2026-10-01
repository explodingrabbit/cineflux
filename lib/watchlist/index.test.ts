import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
	useWatchlist,
	getWatchlist,
	isInWatchlist,
	isWatched,
	addToWatchlist,
	removeFromWatchlist,
	replaceWatchlist,
	clearWatchlist,
	markWatched,
	markUnwatched,
	setFilmTone,
	setFilmGenres,
	setFilmProviders,
	matchesMoodFilter,
	isMoodFilterActive,
	pickedMoodAxisCount,
	isFullMoodMatch,
	moodMatchStrength,
	matchedMoodTags,
	pickedMoodLabels,
	isGenreFilterActive,
	matchesGenreFilter,
	genreMatchCount,
	matchedGenreLabels,
	genreCountsForWatchlist,
	isProviderFilter,
	isProviderFilterActive,
	matchesProviderFilter,
	matchedProviders,
	providerCountsForWatchlist,
	pickedProviderNames,
	flattenWatchProviders,
	isProvidersStale,
	joinWithOr,
	matchesSearchQuery,
	compareByQueueSort,
	formatRelativeAddedAt,
	EMPTY_MOOD_FILTER,
	MOOD_AXIS_LABELS,
	__resetWatchlistForTests,
	type WatchlistEntry,
	type FilmTone,
	type MoodFilter,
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
	// The hook stores its state in a module-level singleton (by design — see
	// watchlist.ts) so it can be shared across every call site. That same
	// singleton would leak state between tests without an explicit reset.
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

describe('mood filter', () => {
	const tone: FilmTone = {
		energy: 2, impact: -2, world: 1, stimulus: -1, tone: 0, logic: 0, confidence: 'high',
	};

	const filterFor = (overrides: Partial<MoodFilter>): MoodFilter => ({ ...EMPTY_MOOD_FILTER, ...overrides });

	describe('isMoodFilterActive', () => {
		it('is false when nothing is picked', () => {
			expect(isMoodFilterActive(EMPTY_MOOD_FILTER)).toBe(false);
		});

		it('is true when any single axis is picked', () => {
			expect(isMoodFilterActive(filterFor({ impact: -1 }))).toBe(true);
		});
	});

	describe('pickedMoodLabels', () => {
		it('is empty for EMPTY_MOOD_FILTER', () => {
			expect(pickedMoodLabels(EMPTY_MOOD_FILTER)).toEqual([]);
		});

		it('returns the negative pole label for a negative pick', () => {
			expect(pickedMoodLabels(filterFor({ impact: -1 }))).toEqual([MOOD_AXIS_LABELS.impact.negative]);
		});

		it('returns the positive pole label for a positive pick', () => {
			expect(pickedMoodLabels(filterFor({ energy: 1 }))).toEqual([MOOD_AXIS_LABELS.energy.positive]);
		});

		it('returns one label per picked axis regardless of any entry', () => {
			const filter = filterFor({ energy: 1, impact: -1 });
			expect(pickedMoodLabels(filter)).toEqual([MOOD_AXIS_LABELS.energy.positive, MOOD_AXIS_LABELS.impact.negative]);
		});
	});

	describe('pickedMoodAxisCount', () => {
		it('is 0 for EMPTY_MOOD_FILTER', () => {
			expect(pickedMoodAxisCount(EMPTY_MOOD_FILTER)).toBe(0);
		});

		it('counts a single picked axis', () => {
			expect(pickedMoodAxisCount(filterFor({ impact: -1 }))).toBe(1);
		});

		it('counts multiple picked axes regardless of which pole is picked', () => {
			expect(pickedMoodAxisCount(filterFor({ energy: 1, impact: -1 }))).toBe(2);
		});
	});

	describe('isFullMoodMatch', () => {
		it('is true when no axis is picked, including for an unscored entry', () => {
			expect(isFullMoodMatch(entry(1), EMPTY_MOOD_FILTER)).toBe(true);
			expect(isFullMoodMatch(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(true);
		});

		it('is true for a single picked axis the entry matches', () => {
			expect(isFullMoodMatch(entry(1, { tone }), filterFor({ impact: -1 }))).toBe(true);
		});

		it('is false for a single picked axis the entry misses', () => {
			expect(isFullMoodMatch(entry(1, { tone }), filterFor({ energy: -1 }))).toBe(false);
		});

		it('is true when the entry matches every one of 2+ picked axes', () => {
			// energy: 1 (fast paced) matches tone.energy=2; impact: -1 (bleak)
			// matches tone.impact=-2 — both picked axes hit.
			const filter = filterFor({ energy: 1, impact: -1 });
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(true);
		});

		it('is false when the entry matches only some of 2+ picked axes', () => {
			// energy: -1 is the wrong direction (tone.energy is +2); impact: -1
			// matches. matchesMoodFilter would still be true (OR), but this is
			// only a partial match.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(false);
		});

		it('is false when the entry matches none of 2+ picked axes', () => {
			// Unreachable via the UI — matchesMoodFilter already excludes such
			// entries upstream — but tested here for robustness in isolation.
			const filter = filterFor({ energy: -1, world: -1 }); // both wrong direction
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(false);
		});

		it('is false for a toneless entry once 2+ axes are picked', () => {
			expect(isFullMoodMatch(entry(1), filterFor({ energy: 1, impact: -1 }))).toBe(false);
		});
	});

	describe('matchesMoodFilter', () => {
		it('matches everything when no axis is picked, including an unscored entry', () => {
			expect(matchesMoodFilter(entry(1), EMPTY_MOOD_FILTER)).toBe(true);
			expect(matchesMoodFilter(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(true);
		});

		it('excludes an unscored entry once any axis is picked', () => {
			expect(matchesMoodFilter(entry(1), filterFor({ impact: -1 }))).toBe(false);
		});

		it('requires a strict sign match on a picked axis', () => {
			const filter = filterFor({ energy: 1, impact: -1 }); // fast paced + bleak
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(true); // energy: 2, impact: -2

			const wrongDirection = filterFor({ energy: -1 }); // slow burn, but tone.energy is +2
			expect(matchesMoodFilter(entry(1, { tone }), wrongDirection)).toBe(false);
		});

		it('ORs picked axes together — matching just one is enough', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), but
			// impact: -1 (bleak) is correct (tone.impact is -2), so the entry
			// should still match overall.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(true);
		});

		it('treats a genuinely balanced (0) score as matching neither pole', () => {
			const filter = filterFor({ tone: 1 }); // tone axis is 0 (balanced) above
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(false);
			expect(matchesMoodFilter(entry(1, { tone }), filterFor({ tone: -1 }))).toBe(false);
		});
	});

	describe('moodMatchStrength', () => {
		it('is 0 when no axis is picked, regardless of tone', () => {
			expect(moodMatchStrength(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(0);
		});

		it('is 0 for an unscored entry even when axes are picked', () => {
			expect(moodMatchStrength(entry(1), filterFor({ impact: -1 }))).toBe(0);
		});

		it('sums the magnitude of only the picked axes', () => {
			// impact: -2 (picked) + world: 1 (picked); energy: 2 is not picked, so
			// it must not contribute despite being the largest magnitude.
			const filter = filterFor({ impact: -1, world: 1 });
			expect(moodMatchStrength(entry(1, { tone }), filter)).toBe(3);
		});

		it('excludes a picked axis the entry misses, even though matchesMoodFilter still passes overall', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), so it
			// must not contribute; impact: -1 (bleak) is correct (tone.impact is
			// -2) and contributes its magnitude.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(moodMatchStrength(entry(1, { tone }), filter)).toBe(2);
		});

		it('ranks a stronger lean above a weaker one on the same picked axis', () => {
			const filter = filterFor({ energy: 1 });
			const strong = entry(1, { tone: { ...tone, energy: 2 } });
			const weak = entry(2, { tone: { ...tone, energy: 1 } });

			expect(moodMatchStrength(strong, filter)).toBeGreaterThan(moodMatchStrength(weak, filter));
		});
	});

	describe('matchedMoodTags', () => {
		it('is empty when no axis is picked', () => {
			expect(matchedMoodTags(entry(1, { tone }), EMPTY_MOOD_FILTER)).toEqual([]);
		});

		it('is empty for an unscored entry even when axes are picked', () => {
			expect(matchedMoodTags(entry(1), filterFor({ impact: -1 }))).toEqual([]);
		});

		it('returns the negative pole label for a matched negative pick', () => {
			expect(matchedMoodTags(entry(1, { tone }), filterFor({ impact: -1 })))
				.toEqual([{ label: MOOD_AXIS_LABELS.impact.negative, strength: 2 }]);
		});

		it('returns the positive pole label for a matched positive pick', () => {
			expect(matchedMoodTags(entry(1, { tone }), filterFor({ energy: 1 })))
				.toEqual([{ label: MOOD_AXIS_LABELS.energy.positive, strength: 2 }]);
		});

		it('excludes a picked axis the entry misses', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), so it
			// must not appear; impact: -1 (bleak) is correct and should.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(matchedMoodTags(entry(1, { tone }), filter))
				.toEqual([{ label: MOOD_AXIS_LABELS.impact.negative, strength: 2 }]);
		});

		it('orders multiple matches by descending strength', () => {
			// impact: -2 (picked, abs 2) should lead world: 1 (picked, abs 1).
			const filter = filterFor({ impact: -1, world: 1 });
			expect(matchedMoodTags(entry(1, { tone }), filter)).toEqual([
				{ label: MOOD_AXIS_LABELS.impact.negative, strength: 2 },
				{ label: MOOD_AXIS_LABELS.world.positive, strength: 1 },
			]);
		});

		it('reports strength as the absolute value of a weaker (±1) lean', () => {
			// stimulus: -1 (picked) has abs 1, distinct from the ±2 axes above.
			const filter = filterFor({ stimulus: -1 });
			expect(matchedMoodTags(entry(1, { tone }), filter))
				.toEqual([{ label: MOOD_AXIS_LABELS.stimulus.negative, strength: 1 }]);
		});
	});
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
	});

	describe('joinWithOr', () => {
		it('returns a single item unchanged', () => {
			expect(joinWithOr(['Horror'])).toBe('Horror');
		});

		it('returns an empty string for an empty list', () => {
			expect(joinWithOr([])).toBe('');
		});

		it('joins two items with "or" and no comma', () => {
			expect(joinWithOr(['Horror', 'Comedy'])).toBe('Horror or Comedy');
		});

		it('joins three or more items with commas and a final "or", no Oxford comma', () => {
			expect(joinWithOr(['Horror', 'Comedy', 'Sci-fi'])).toBe('Horror, Comedy or Sci-fi');
		});
	});
});

describe('provider filter', () => {
	const netflix = { id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' as const };
	const stan = { id: 21, name: 'Stan', logoPath: null, kind: 'flatrate' as const };

	describe('isProviderFilter', () => {
		it('accepts a well-formed filter', () => {
			expect(isProviderFilter({ enabled: true, ids: [8, 21] })).toBe(true);
		});

		it('rejects non-objects', () => {
			expect(isProviderFilter(null)).toBe(false);
			expect(isProviderFilter('nope')).toBe(false);
		});

		it('rejects a non-boolean enabled', () => {
			expect(isProviderFilter({ enabled: 'yes', ids: [] })).toBe(false);
		});

		it('rejects a non-array or mistyped ids', () => {
			expect(isProviderFilter({ enabled: true, ids: 'nope' })).toBe(false);
			expect(isProviderFilter({ enabled: true, ids: ['8'] })).toBe(false);
		});
	});

	describe('isProviderFilterActive', () => {
		it('is false when off, even with picks', () => {
			expect(isProviderFilterActive({ enabled: false, ids: [8] })).toBe(false);
		});

		it('is false when on but nothing is picked', () => {
			expect(isProviderFilterActive({ enabled: true, ids: [] })).toBe(false);
		});

		it('is true only once both on and something is picked', () => {
			expect(isProviderFilterActive({ enabled: true, ids: [8] })).toBe(true);
		});
	});

	describe('matchesProviderFilter', () => {
		it('matches everything when the filter is off, including an entry with no providers', () => {
			expect(matchesProviderFilter(entry(1), { enabled: false, ids: [8] })).toBe(true);
		});

		it('matches everything when on but nothing is picked', () => {
			expect(matchesProviderFilter(entry(1), { enabled: true, ids: [] })).toBe(true);
		});

		it('excludes an entry with no providers once the filter is active', () => {
			expect(matchesProviderFilter(entry(1), { enabled: true, ids: [8] })).toBe(false);
		});

		it('ORs picked providers together — matching just one is enough', () => {
			expect(matchesProviderFilter(entry(1, { providers: [netflix] }), { enabled: true, ids: [8, 21] })).toBe(true);
		});

		it('excludes an entry whose providers overlap none of the picks', () => {
			expect(matchesProviderFilter(entry(1, { providers: [netflix] }), { enabled: true, ids: [21] })).toBe(false);
		});
	});

	describe('matchedProviders', () => {
		it('is empty when the filter is off, even with providers present', () => {
			expect(matchedProviders(entry(1, { providers: [netflix, stan] }), { enabled: false, ids: [8] })).toEqual([]);
		});

		it('is empty when the entry has no providers', () => {
			expect(matchedProviders(entry(1), { enabled: true, ids: [8] })).toEqual([]);
		});

		it('returns only the picked-and-present providers, in the entry\'s own order', () => {
			expect(matchedProviders(entry(1, { providers: [stan, netflix] }), { enabled: true, ids: [8] })).toEqual([netflix]);
		});
	});

	describe('providerCountsForWatchlist', () => {
		it('is empty for an empty watchlist', () => {
			expect(providerCountsForWatchlist([])).toEqual([]);
		});

		it('ignores entries with no providers', () => {
			expect(providerCountsForWatchlist([entry(1)])).toEqual([]);
		});

		it('counts each provider across entries and sorts by count descending', () => {
			const watchlist = [
				entry(1, { providers: [netflix, stan] }),
				entry(2, { providers: [netflix] }),
			];
			expect(providerCountsForWatchlist(watchlist)).toEqual([
				{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate', count: 2 },
				{ id: 21, name: 'Stan', logoPath: null, kind: 'flatrate', count: 1 },
			]);
		});
	});

	describe('pickedProviderNames', () => {
		const counts = [
			{ id: 8, name: 'Netflix' },
			{ id: 21, name: 'Stan' },
		];

		it('is empty when the filter is off, even with picks', () => {
			expect(pickedProviderNames({ enabled: false, ids: [8] }, counts)).toEqual([]);
		});

		it('returns the picked names in catalogue order when active', () => {
			expect(pickedProviderNames({ enabled: true, ids: [21, 8] }, counts)).toEqual(['Netflix', 'Stan']);
		});
	});

	describe('flattenWatchProviders', () => {
		it('is empty for null', () => {
			expect(flattenWatchProviders(null)).toEqual([]);
		});

		it('merges free+ads into "free" and rent+buy into "rentBuy", ordered free > flatrate > rentBuy', () => {
			const providers = {
				buy: [{ provider_id: 2, provider_name: 'Apple TV', logo_path: null, display_priority: 1 }],
				flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 2 }],
				ads: [{ provider_id: 99, provider_name: 'Tubi', logo_path: null, display_priority: 5 }],
			};
			expect(flattenWatchProviders(providers)).toEqual([
				{ id: 99, name: 'Tubi', logoPath: null, kind: 'free' },
				{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' },
				{ id: 2, name: 'Apple TV', logoPath: null, kind: 'rentBuy' },
			]);
		});

		it('orders providers within the same kind by display_priority', () => {
			const providers = {
				flatrate: [
					{ provider_id: 8, provider_name: 'Netflix', logo_path: null, display_priority: 2 },
					{ provider_id: 2, provider_name: 'Disney+', logo_path: null, display_priority: 1 },
				],
			};
			expect(flattenWatchProviders(providers).map(p => p.id)).toEqual([2, 8]);
		});

		it('dedupes a provider offered under more than one category, keeping the higher-precedence kind', () => {
			const providers = {
				flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 1 }],
				rent: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.png', display_priority: 5 }],
			};
			expect(flattenWatchProviders(providers)).toEqual([{ id: 8, name: 'Netflix', logoPath: '/netflix.png', kind: 'flatrate' }]);
		});
	});

	describe('isProvidersStale', () => {
		const now = new Date('2026-02-01T00:00:00.000Z');

		it('is stale when there are no providers yet', () => {
			expect(isProvidersStale(entry(1), 'AU', now)).toBe(true);
		});

		it('is stale when the stored region differs from the current one', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'US', providersFetchedAt: now.toISOString() });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});

		it('is not stale within the staleness window for the same region', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: '2026-01-29T00:00:00.000Z' });
			expect(isProvidersStale(e, 'AU', now)).toBe(false);
		});

		it('is stale once older than PROVIDERS_STALE_MS', () => {
			const e = entry(1, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: '2026-01-01T00:00:00.000Z' });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});

		it('is stale when a stored provider predates `kind` and has none, even if otherwise fresh', () => {
			const legacyProvider = { id: 8, name: 'Netflix', logoPath: null } as unknown as typeof netflix;
			const e = entry(1, { providers: [legacyProvider], providersRegion: 'AU', providersFetchedAt: now.toISOString() });
			expect(isProvidersStale(e, 'AU', now)).toBe(true);
		});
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

	describe('formatRelativeAddedAt', () => {
		const now = new Date('2026-01-10T00:00:00.000Z');

		it('is "Today" for the same day', () => {
			expect(formatRelativeAddedAt('2026-01-10T00:00:00.000Z', now)).toBe('Today');
		});

		it('is "Yesterday" for exactly one day ago', () => {
			expect(formatRelativeAddedAt('2026-01-09T00:00:00.000Z', now)).toBe('Yesterday');
		});

		it('is "Nd ago" under a week', () => {
			expect(formatRelativeAddedAt('2026-01-07T00:00:00.000Z', now)).toBe('3d ago');
		});

		it('is "Nwk ago" under two months', () => {
			expect(formatRelativeAddedAt('2025-12-13T00:00:00.000Z', now)).toBe('4wk ago');
		});

		it('is "Nmo ago" at two months or more', () => {
			expect(formatRelativeAddedAt('2025-09-10T00:00:00.000Z', now)).toBe('4mo ago');
		});
	});
});
