'use client';

import useSWR from 'swr';
import { preloadFilmDetails } from './useFilmDetails';
import { useDebouncedValue } from './useDebouncedValue';
import { useMediaQuery } from './useMediaQuery';

// What the hover panel shows about a film. Each field is absent (empty or
// null) when TMDB has nothing for it.
export type FilmPanelMeta = {
	genres: string[];
	// The plot synopsis. Null when TMDB has none, which it reports as an empty
	// string.
	overview: string | null;
};

// How long a film must stay hovered before its details are fetched, so
// sweeping the pointer across a row doesn't fetch every film it crosses.
const HOVER_INTENT_MS = 150;

const metaKey = (filmId: string) => ['film-panel-meta', filmId] as const;

// Null rather than an empty meta when there's nothing to show, so the panel
// leaves the details out entirely. A film rested on is likely to be clicked,
// so this starts on what its preview shows too.
const fetchFilmPanelMeta = async ([, filmId]: readonly [string, string]): Promise<FilmPanelMeta | null> => {
	const { film } = await preloadFilmDetails(filmId, { tone: false });
	const meta: FilmPanelMeta = {
		genres: film.genres.map(genre => genre.name),
		overview: film.overview.trim() || null,
	};
	return meta.genres.length === 0 && meta.overview === null ? null : meta;
};

// Genres and synopsis for the film whose hover panel is showing,
// fetched on demand once the pointer has rested on it. Nothing is fetched
// without a hover-capable pointer, since the panel never shows otherwise.
// `isLoading` is true from the moment a film is highlighted until its
// details arrive; a failed fetch simply leaves `meta` null.
export function useFilmPanelMeta(filmId: number | null): { meta: FilmPanelMeta | null; isLoading: boolean } {
	const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
	const id = canHover && filmId !== null ? String(filmId) : null;
	const settledId = useDebouncedValue(id, HOVER_INTENT_MS);

	// Reads the shared cache without fetching, so a film already looked up
	// shows straight away instead of waiting out the hover delay.
	const { data: cached } = useSWR<FilmPanelMeta | null>(id ? metaKey(id) : null);

	const { error } = useSWR(id !== null && settledId === id ? metaKey(id) : null, fetchFilmPanelMeta, {
		revalidateIfStale: false,
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
		shouldRetryOnError: false,
	});

	return {
		meta: cached ?? null,
		isLoading: id !== null && cached === undefined && error === undefined,
	};
}
