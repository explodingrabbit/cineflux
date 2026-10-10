import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILM_RECOMMENDATIONS_CACHE_VERSION } from '@/lib/suggestions/types';
import { readCachedFilmRecommendations, writeCachedFilmRecommendations } from './browser';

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
