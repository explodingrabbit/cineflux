import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	FILM_LINEAGE_CACHE_VERSION,
	FILM_PATHS_CACHE_VERSION,
	FILM_PEOPLE_CACHE_VERSION,
	FILM_RECOMMENDATIONS_CACHE_VERSION,
	WATCHLIST_SUGGESTIONS_CACHE_VERSION,
	type FilmLineageResponse,
	type FilmPeople,
	type FilmSuggestions,
} from '@/lib/suggestions/types';
import type { SavedSuggestionRow } from '@/lib/suggestions/watchlist-suggestions';
import { PRESERVED_KEYS, missingPreservedKeys, seedPreservedKeys } from './test-keys';
import {
	clearFilmCaches,
	readCachedFilmLineage,
	readCachedFilmPaths,
	readCachedFilmPeople,
	readCachedFilmRecommendations,
	readSavedSuggestionRow,
	writeCachedFilmLineage,
	writeCachedFilmPeople,
	writeCachedFilmRecommendations,
	writeSavedSuggestionRow,
} from './browser';

const KEY = 'cineflux:film-recommendations:42';
const DAY_MS = 24 * 60 * 60 * 1000;
const data = { filmId: 42, films: [] };

afterEach(() => {
	window.localStorage.clear();
	vi.restoreAllMocks();
});

describe('film recommendations browser cache', () => {
	it('round-trips a fresh entry', () => {
		writeCachedFilmRecommendations('42', data, 1000);

		expect(readCachedFilmRecommendations('42', 1000 + DAY_MS)).toEqual(data);
	});

	it('treats an entry older than 30 days as a miss', () => {
		writeCachedFilmRecommendations('42', data, 1000);

		expect(readCachedFilmRecommendations('42', 1000 + 31 * DAY_MS)).toBeNull();
	});

	it('treats a version mismatch as a miss', () => {
		window.localStorage.setItem(KEY, JSON.stringify({ version: FILM_RECOMMENDATIONS_CACHE_VERSION + 1, fetchedAt: Date.now(), data }));

		expect(readCachedFilmRecommendations('42')).toBeNull();
	});

	it('treats malformed JSON as a miss', () => {
		window.localStorage.setItem(KEY, '{not json');

		expect(readCachedFilmRecommendations('42')).toBeNull();
	});

	it("doesn't throw when the write fails", () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('QuotaExceededError');
		});

		expect(() => writeCachedFilmRecommendations('42', data)).not.toThrow();
	});
});

describe('film lineage browser cache', () => {
	const lineage: FilmLineageResponse = {
		movie: 'Mad Max 2',
		groups: [],
		series: { name: 'Mad Max Collection', films: [{ id: 1, title: 'Mad Max', release_year: '1979', poster_path: null }] },
	};

	it('round-trips a fresh entry, series included', () => {
		writeCachedFilmLineage('42', lineage, 1000);

		expect(readCachedFilmLineage('42', 1000 + DAY_MS)).toEqual(lineage);
	});

	it('treats an entry older than 30 days as a miss', () => {
		writeCachedFilmLineage('42', lineage, 1000);

		expect(readCachedFilmLineage('42', 1000 + 31 * DAY_MS)).toBeNull();
	});

	it('treats an entry with no fetch time as a miss', () => {
		window.localStorage.setItem('cineflux:film-lineage:42', JSON.stringify({ version: FILM_LINEAGE_CACHE_VERSION, data: lineage }));

		expect(readCachedFilmLineage('42')).toBeNull();
	});
});

describe('film people browser cache', () => {
	const people: FilmPeople = { movie: 'Mad Max 2', groups: [] };

	it('round-trips a fresh entry', () => {
		writeCachedFilmPeople('42', people, 1000);

		expect(readCachedFilmPeople('42', 1000 + DAY_MS)).toEqual(people);
	});

	it('treats an entry older than 30 days as a miss', () => {
		writeCachedFilmPeople('42', people, 1000);

		expect(readCachedFilmPeople('42', 1000 + 31 * DAY_MS)).toBeNull();
	});

	it('treats an entry with no fetch time as a miss', () => {
		window.localStorage.setItem('cineflux:film-people:42', JSON.stringify({ version: FILM_PEOPLE_CACHE_VERSION, data: people }));

		expect(readCachedFilmPeople('42')).toBeNull();
	});
});

describe('film paths browser cache', () => {
	it('still returns an entry with no fetch time', () => {
		const paths: FilmSuggestions = { movie: 'Mad Max 2', groups: [] };
		window.localStorage.setItem('cineflux:film-paths:42', JSON.stringify({ version: FILM_PATHS_CACHE_VERSION, data: paths }));

		expect(readCachedFilmPaths('42')).toEqual(paths);
	});
});

describe('saved suggestion row browser cache', () => {
	const KEY = 'cineflux:watchlist-suggestions';
	const row: SavedSuggestionRow = {
		day: '2026-11-08',
		seeds: [{ filmId: 1, title: 'Film 1', watched: true }],
		suggestions: [{
			film: { id: 10, title: 'Rec 10', release_year: '2000', poster_path: '/p.jpg', vote_average: 7, vote_count: 100 },
			seeds: [{ filmId: 1, title: 'Film 1', watched: true }],
		}],
	};

	it('round-trips the row for its own day', () => {
		writeSavedSuggestionRow(row);

		expect(readSavedSuggestionRow('2026-11-08')).toEqual(row);
	});

	it('treats another day as a miss', () => {
		writeSavedSuggestionRow(row);

		expect(readSavedSuggestionRow('2026-11-09')).toBeNull();
	});

	it('treats a version mismatch as a miss', () => {
		window.localStorage.setItem(KEY, JSON.stringify({ version: WATCHLIST_SUGGESTIONS_CACHE_VERSION + 1, row }));

		expect(readSavedSuggestionRow('2026-11-08')).toBeNull();
	});

	it('treats malformed or misshapen data as a miss', () => {
		window.localStorage.setItem(KEY, '{not json');
		expect(readSavedSuggestionRow('2026-11-08')).toBeNull();

		window.localStorage.setItem(KEY, JSON.stringify({ version: WATCHLIST_SUGGESTIONS_CACHE_VERSION, row: { day: '2026-11-08' } }));
		expect(readSavedSuggestionRow('2026-11-08')).toBeNull();
	});

	it("doesn't throw when the write fails", () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('quota exceeded');
		});

		expect(() => writeSavedSuggestionRow(row)).not.toThrow();
	});
});

describe('clearFilmCaches', () => {
	it('deletes every film cache entry and nothing else', () => {
		for (let i = 0; i < 5; i++) {
			window.localStorage.setItem(`cineflux:film-paths:${i}`, '{}');
			window.localStorage.setItem(`cineflux:film-people:${i}`, '{}');
		}
		window.localStorage.setItem('cineflux:film-lineage:1', '{}');
		window.localStorage.setItem('cineflux:film-recommendations:1', '{}');
		seedPreservedKeys();

		expect(clearFilmCaches()).toBe(true);

		expect(Object.keys(window.localStorage).sort()).toEqual([...PRESERVED_KEYS].sort());
		expect(missingPreservedKeys()).toEqual([]);
	});

	it('reports when there was nothing to delete', () => {
		seedPreservedKeys();

		expect(clearFilmCaches()).toBe(false);
	});

	it("doesn't throw when storage is unavailable", () => {
		vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
			throw new Error('SecurityError');
		});
		window.localStorage.setItem('cineflux:film-paths:1', '{}');

		expect(clearFilmCaches()).toBe(false);
	});
});
