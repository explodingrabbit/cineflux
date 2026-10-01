import {
	FILM_PATHS_CACHE_VERSION,
	FILM_LINEAGE_CACHE_VERSION,
	FILM_PEOPLE_CACHE_VERSION,
	type FilmSuggestions,
	type FilmLineage,
	type FilmPeople,
} from '@/lib/suggestions/types';

const KEY_PREFIX = 'cineflux:film-paths';
const LINEAGE_KEY_PREFIX = 'cineflux:film-lineage';
const PEOPLE_KEY_PREFIX = 'cineflux:film-people';

type CachedEntry = { version: number; data: FilmSuggestions };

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

export function writeCachedFilmPaths(filmId: string, data: FilmSuggestions): void {
	try {
		window.localStorage.setItem(
			`${KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_PATHS_CACHE_VERSION, data } satisfies CachedEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedLineageEntry = { version: number; data: FilmLineage };

export function readCachedFilmLineage(filmId: string): FilmLineage | null {
	try {
		const raw = window.localStorage.getItem(`${LINEAGE_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedLineageEntry = JSON.parse(raw);
		if (parsed.version !== FILM_LINEAGE_CACHE_VERSION) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmLineage(filmId: string, data: FilmLineage): void {
	try {
		window.localStorage.setItem(
			`${LINEAGE_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_LINEAGE_CACHE_VERSION, data } satisfies CachedLineageEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}

type CachedPeopleEntry = { version: number; data: FilmPeople };

export function readCachedFilmPeople(filmId: string): FilmPeople | null {
	try {
		const raw = window.localStorage.getItem(`${PEOPLE_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedPeopleEntry = JSON.parse(raw);
		if (parsed.version !== FILM_PEOPLE_CACHE_VERSION) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPeople(filmId: string, data: FilmPeople): void {
	try {
		window.localStorage.setItem(
			`${PEOPLE_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_PEOPLE_CACHE_VERSION, data } satisfies CachedPeopleEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}
