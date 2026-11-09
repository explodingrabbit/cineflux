'use client';

import useSWR from 'swr';
import { fetchFilmDetails } from '@/lib/film-detail-fetchers';
import { useDebouncedValue } from './useDebouncedValue';
import { useMediaQuery } from './useMediaQuery';

// What the reason panel shows about a film. Each field is absent (null or
// empty) when TMDB has nothing meaningful for it.
export type FilmPanelMeta = {
	// Null when the film has no votes, since TMDB then reports a rating of 0.
	rating: number | null;
	voteCount: number;
	// Minutes. Null when TMDB has no runtime, which it reports as 0.
	runtime: number | null;
	genres: string[];
};

// How long a film must stay hovered before its details are fetched, so
// sweeping the pointer across a row doesn't fetch every film it crosses.
const HOVER_INTENT_MS = 150;

const metaKey = (filmId: string) => ['film-panel-meta', filmId] as const;

// Null rather than an empty meta when there's nothing to show, so the panel
// leaves the metadata block out entirely.
const fetchFilmPanelMeta = async ([, filmId]: readonly [string, string]): Promise<FilmPanelMeta | null> => {
	const film = await fetchFilmDetails(filmId);
	const meta: FilmPanelMeta = {
		rating: film.vote_count > 0 ? film.vote_average : null,
		voteCount: film.vote_count,
		runtime: film.runtime > 0 ? film.runtime : null,
		genres: film.genres.map(genre => genre.name),
	};
	return meta.rating === null && meta.runtime === null && meta.genres.length === 0 ? null : meta;
};

// Rating, runtime and genres for the film whose reason panel is showing,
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
