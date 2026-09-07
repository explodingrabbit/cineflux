import { FILM_PATHS_CACHE_VERSION, type FilmSuggestions } from '@/lib/suggestions/types';

const KEY_PREFIX = 'cineflux:film-paths';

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
