import type { FilmPaths } from '@/app/api/film/[id]/paths/route';

// Bump whenever the prompt, JSON schema, or model changes meaningfully —
// this invalidates every previously cached entry without touching them.
const CACHE_VERSION = 1;
const KEY_PREFIX = 'cineflux:film-paths';

type CachedEntry = { version: number; data: FilmPaths };

export function readCachedFilmPaths(filmId: string): FilmPaths | null {
	try {
		const raw = window.localStorage.getItem(`${KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedEntry = JSON.parse(raw);
		if (parsed.version !== CACHE_VERSION) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmPaths(filmId: string, data: FilmPaths): void {
	try {
		window.localStorage.setItem(
			`${KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: CACHE_VERSION, data } satisfies CachedEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}
