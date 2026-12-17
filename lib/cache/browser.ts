import {
	FILM_PATHS_CACHE_VERSION,
	FILM_LINEAGE_CACHE_VERSION,
	FILM_PEOPLE_CACHE_VERSION,
	FILM_RECOMMENDATIONS_CACHE_VERSION,
	WATCHLIST_SUGGESTIONS_CACHE_VERSION,
	type FilmSuggestions,
	type FilmLineageResponse,
	type FilmPeople,
	type FilmRecommendations,
} from '@/lib/suggestions/types';
import type { SavedSuggestionRow } from '@/lib/suggestions/watchlist-suggestions';

const KEY_PREFIX = 'cineflux:film-paths';
const LINEAGE_KEY_PREFIX = 'cineflux:film-lineage';
const PEOPLE_KEY_PREFIX = 'cineflux:film-people';
const RECOMMENDATIONS_KEY_PREFIX = 'cineflux:film-recommendations';
const SUGGESTION_ROW_KEY = 'cineflux:watchlist-suggestions';

// The trailing colon keeps a match to these caches' own entries; every other
// `cineflux:` key holds data that can't be refetched.
const FILM_CACHE_PREFIXES = [KEY_PREFIX, LINEAGE_KEY_PREFIX, PEOPLE_KEY_PREFIX, RECOMMENDATIONS_KEY_PREFIX].map(prefix => `${prefix}:`);

const isFilmCacheKey = (key: string) => FILM_CACHE_PREFIXES.some(prefix => key.startsWith(prefix));

// Keys are collected before any is removed: removing while walking
// localStorage by index shifts the later keys down and skips some.
const listFilmCacheKeys = (): string[] => {
	const keys: string[] = [];
	for (let i = 0; i < window.localStorage.length; i++) {
		const key = window.localStorage.key(i);
		if (key !== null && isFilmCacheKey(key)) keys.push(key);
	}
	return keys;
};

// Returns whether anything was deleted.
export function clearFilmCaches(): boolean {
	try {
		const keys = listFilmCacheKeys();
		keys.forEach(key => window.localStorage.removeItem(key));
		return keys.length > 0;
	} catch {
		return false;
	}
}

// AI output alone is kept until its version changes, but any entry holding
// plain TMDB data must also expire: TMDB's terms cap how long it may be kept.
const TMDB_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// No expiry, since AI output alone is governed by its version; an entry
// without `fetchedAt` is still valid.
type CachedEntry = { version: number; fetchedAt?: number; data: FilmSuggestions };

export function readCachedFilmPaths(filmId: string): FilmSuggestions | null {
	try {
		const raw = window.localStorage.getItem(`${KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedEntry = JSON.parse(raw);
		if (parsed.version !== FILM_PATHS_CACHE_VERSION) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPaths(filmId: string, data: FilmSuggestions, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			`${KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_PATHS_CACHE_VERSION, fetchedAt: now, data } satisfies CachedEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

// Holds the film's TMDB series beside the AI groups, so it expires too.
type CachedLineageEntry = { version: number; fetchedAt: number; data: FilmLineageResponse };

export function readCachedFilmLineage(filmId: string, now: number = Date.now()): FilmLineageResponse | null {
	try {
		const raw = window.localStorage.getItem(`${LINEAGE_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedLineageEntry = JSON.parse(raw);
		if (parsed.version !== FILM_LINEAGE_CACHE_VERSION) return null;
		if (typeof parsed.fetchedAt !== 'number' || now - parsed.fetchedAt > TMDB_TTL_MS) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmLineage(filmId: string, data: FilmLineageResponse, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			`${LINEAGE_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_LINEAGE_CACHE_VERSION, fetchedAt: now, data } satisfies CachedLineageEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedPeopleEntry = { version: number; fetchedAt: number; data: FilmPeople };

export function readCachedFilmPeople(filmId: string, now: number = Date.now()): FilmPeople | null {
	try {
		const raw = window.localStorage.getItem(`${PEOPLE_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedPeopleEntry = JSON.parse(raw);
		if (parsed.version !== FILM_PEOPLE_CACHE_VERSION) return null;
		if (typeof parsed.fetchedAt !== 'number' || now - parsed.fetchedAt > TMDB_TTL_MS) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPeople(filmId: string, data: FilmPeople, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			`${PEOPLE_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_PEOPLE_CACHE_VERSION, fetchedAt: now, data } satisfies CachedPeopleEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedRecommendationsEntry = { version: number; fetchedAt: number; data: FilmRecommendations };

export function readCachedFilmRecommendations(filmId: string, now: number = Date.now()): FilmRecommendations | null {
	try {
		const raw = window.localStorage.getItem(`${RECOMMENDATIONS_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedRecommendationsEntry = JSON.parse(raw);
		if (parsed.version !== FILM_RECOMMENDATIONS_CACHE_VERSION) return null;
		if (typeof parsed.fetchedAt !== 'number' || now - parsed.fetchedAt > TMDB_TTL_MS) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmRecommendations(filmId: string, data: FilmRecommendations, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			`${RECOMMENDATIONS_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_RECOMMENDATIONS_CACHE_VERSION, fetchedAt: now, data } satisfies CachedRecommendationsEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedSuggestionRowEntry = { version: number; row: SavedSuggestionRow };

// One row per browser, and only the given day's: a row from any other day is
// a miss.
export function readSavedSuggestionRow(day: string): SavedSuggestionRow | null {
	try {
		const raw = window.localStorage.getItem(SUGGESTION_ROW_KEY);
		if (!raw) return null;
		const parsed: CachedSuggestionRowEntry = JSON.parse(raw);
		if (parsed.version !== WATCHLIST_SUGGESTIONS_CACHE_VERSION) return null;
		const { row } = parsed;
		if (row.day !== day || !Array.isArray(row.seeds) || !Array.isArray(row.suggestions)) return null;
		return row;
	} catch {
		return null;
	}
}

export function writeSavedSuggestionRow(row: SavedSuggestionRow): void {
	try {
		window.localStorage.setItem(
			SUGGESTION_ROW_KEY,
			JSON.stringify({ version: WATCHLIST_SUGGESTIONS_CACHE_VERSION, row } satisfies CachedSuggestionRowEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}
