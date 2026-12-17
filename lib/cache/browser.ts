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

const SUGGESTION_ROW_KEY = 'cineflux:watchlist-suggestions';

// AI output alone is kept until its version changes, but any entry holding
// plain TMDB data must also expire: TMDB's terms cap how long it may be kept.
const TMDB_TTL_MS = 30 * 24 * 60 * 60 * 1000;

type FilmCache = { prefix: string; version: number; expires: boolean };

const PATHS_CACHE: FilmCache = { prefix: 'cineflux:film-paths', version: FILM_PATHS_CACHE_VERSION, expires: false };
// Holds the film's TMDB series beside the AI groups, so it expires too.
const LINEAGE_CACHE: FilmCache = { prefix: 'cineflux:film-lineage', version: FILM_LINEAGE_CACHE_VERSION, expires: true };
const PEOPLE_CACHE: FilmCache = { prefix: 'cineflux:film-people', version: FILM_PEOPLE_CACHE_VERSION, expires: true };
const RECOMMENDATIONS_CACHE: FilmCache = { prefix: 'cineflux:film-recommendations', version: FILM_RECOMMENDATIONS_CACHE_VERSION, expires: true };

const FILM_CACHES = [PATHS_CACHE, LINEAGE_CACHE, PEOPLE_CACHE, RECOMMENDATIONS_CACHE];

const filmCacheKey = (cache: FilmCache, filmId: string) => `${cache.prefix}:${filmId}`;

// An expiring entry with no `fetchedAt` can't be dated, so it counts as expired.
const isUsable = (cache: FilmCache, entry: { version?: unknown; fetchedAt?: unknown }, now: number): boolean => {
	if (entry.version !== cache.version) return false;
	if (!cache.expires) return true;
	return typeof entry.fetchedAt === 'number' && now - entry.fetchedAt <= TMDB_TTL_MS;
};

// The trailing colon keeps a match to these caches' own entries; every other
// `cineflux:` key holds data that can't be refetched.
const filmCacheFor = (key: string) => FILM_CACHES.find(cache => key.startsWith(`${cache.prefix}:`));

// Entries are collected before any is removed: removing while walking
// localStorage by index shifts the later keys down and skips some.
const listFilmCacheEntries = (): { key: string; cache: FilmCache }[] => {
	const entries: { key: string; cache: FilmCache }[] = [];
	for (let i = 0; i < window.localStorage.length; i++) {
		const key = window.localStorage.key(i);
		const cache = key === null ? undefined : filmCacheFor(key);
		if (key !== null && cache) entries.push({ key, cache });
	}
	return entries;
};

// Returns whether anything was deleted.
export function clearFilmCaches(): boolean {
	try {
		const entries = listFilmCacheEntries();
		entries.forEach(({ key }) => window.localStorage.removeItem(key));
		return entries.length > 0;
	} catch {
		return false;
	}
}

const parseEntry = (raw: string | null): { version?: unknown; fetchedAt?: unknown } | null => {
	if (raw === null) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		return typeof parsed === 'object' && parsed !== null ? parsed : null;
	} catch {
		return null;
	}
};

// Characters, keys included, the four film caches may hold between them after
// a sweep: under half the roughly 5MB browsers allow a site, leaving the rest
// for the watchlist, history and the sign-in session.
export const FILM_CACHE_BUDGET = 2_000_000;

// Deletes film cache entries that are malformed or that a read would ignore,
// then, if the rest is over `budget`, the oldest until it fits. An entry with
// no `fetchedAt` counts as oldest.
export function sweepFilmCaches(now: number = Date.now(), budget: number = FILM_CACHE_BUDGET): void {
	try {
		const kept: { key: string; size: number; fetchedAt: number }[] = [];
		for (const { key, cache } of listFilmCacheEntries()) {
			const raw = window.localStorage.getItem(key);
			const entry = parseEntry(raw);
			if (raw === null || entry === null || !isUsable(cache, entry, now)) {
				window.localStorage.removeItem(key);
				continue;
			}
			const fetchedAt = typeof entry.fetchedAt === 'number' ? entry.fetchedAt : 0;
			kept.push({ key, size: key.length + raw.length, fetchedAt });
		}

		let total = kept.reduce((sum, entry) => sum + entry.size, 0);
		kept.sort((a, b) => a.fetchedAt - b.fetchedAt);
		for (const entry of kept) {
			if (total <= budget) break;
			window.localStorage.removeItem(entry.key);
			total -= entry.size;
		}
	} catch {
		// storage unavailable — nothing to tidy
	}
}

// Themes don't expire, so an entry without `fetchedAt` is still valid.
type CachedEntry = { version: number; fetchedAt?: number; data: FilmSuggestions };

export function readCachedFilmPaths(filmId: string): FilmSuggestions | null {
	try {
		const raw = window.localStorage.getItem(filmCacheKey(PATHS_CACHE, filmId));
		if (!raw) return null;
		const parsed: CachedEntry = JSON.parse(raw);
		if (!isUsable(PATHS_CACHE, parsed, Date.now())) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPaths(filmId: string, data: FilmSuggestions, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			filmCacheKey(PATHS_CACHE, filmId),
			JSON.stringify({ version: FILM_PATHS_CACHE_VERSION, fetchedAt: now, data } satisfies CachedEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedLineageEntry = { version: number; fetchedAt: number; data: FilmLineageResponse };

export function readCachedFilmLineage(filmId: string, now: number = Date.now()): FilmLineageResponse | null {
	try {
		const raw = window.localStorage.getItem(filmCacheKey(LINEAGE_CACHE, filmId));
		if (!raw) return null;
		const parsed: CachedLineageEntry = JSON.parse(raw);
		if (!isUsable(LINEAGE_CACHE, parsed, now)) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmLineage(filmId: string, data: FilmLineageResponse, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			filmCacheKey(LINEAGE_CACHE, filmId),
			JSON.stringify({ version: FILM_LINEAGE_CACHE_VERSION, fetchedAt: now, data } satisfies CachedLineageEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedPeopleEntry = { version: number; fetchedAt: number; data: FilmPeople };

export function readCachedFilmPeople(filmId: string, now: number = Date.now()): FilmPeople | null {
	try {
		const raw = window.localStorage.getItem(filmCacheKey(PEOPLE_CACHE, filmId));
		if (!raw) return null;
		const parsed: CachedPeopleEntry = JSON.parse(raw);
		if (!isUsable(PEOPLE_CACHE, parsed, now)) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPeople(filmId: string, data: FilmPeople, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			filmCacheKey(PEOPLE_CACHE, filmId),
			JSON.stringify({ version: FILM_PEOPLE_CACHE_VERSION, fetchedAt: now, data } satisfies CachedPeopleEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedRecommendationsEntry = { version: number; fetchedAt: number; data: FilmRecommendations };

export function readCachedFilmRecommendations(filmId: string, now: number = Date.now()): FilmRecommendations | null {
	try {
		const raw = window.localStorage.getItem(filmCacheKey(RECOMMENDATIONS_CACHE, filmId));
		if (!raw) return null;
		const parsed: CachedRecommendationsEntry = JSON.parse(raw);
		if (!isUsable(RECOMMENDATIONS_CACHE, parsed, now)) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmRecommendations(filmId: string, data: FilmRecommendations, now: number = Date.now()): void {
	try {
		window.localStorage.setItem(
			filmCacheKey(RECOMMENDATIONS_CACHE, filmId),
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
