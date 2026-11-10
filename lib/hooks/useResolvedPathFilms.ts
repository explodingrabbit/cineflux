'use client';

import useSWR from 'swr';
import type { PathFilm, ResolvedPathFilm } from '@/components/PathFilmCard';
import { findTmdbMatch } from '@/lib/film-search-match';

const resolveFilm = async (film: PathFilm): Promise<PathFilm> => {
	if (film.id && film.poster_path) return film;

	const match = await findTmdbMatch(film);

	return match ? {
		...film,
		id: match.id,
		poster_path: match.poster_path,
		backdrop_path: match.backdrop_path,
		// The AI may have used a foreign/original or alternate title to name the film (that's how it
		// matched); once resolved, display TMDB's own title for consistency with the rest of the UI.
		title: match.title || film.title,
		// TMDB's release date can differ from the suggested year; TMDB's wins.
		release_year: match.release_date?.split('-')[0] || film.release_year
	} : film;
};

const resolveFilms = async ([, , films]: [string, string, PathFilm[]]): Promise<PathFilm[]> =>
	Promise.all(films.map(resolveFilm));

// `excludedFilmIds` are films already shown elsewhere on the page.
export const useResolvedPathFilms = (films: PathFilm[], currentFilmId?: number, excludedFilmIds: number[] = []) => {
	const key = films.map(f => `${f.title}|${f.release_year}|${f.id ?? ''}`).join(',');

	const { data, isLoading } = useSWR(
		['resolved-path-films', key, films],
		resolveFilms,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);

	const seenIds = new Set<number>();

	const resolvedFilms = (data ?? []).filter((film): film is ResolvedPathFilm => {
		// Suggestions the roadmap generated but that don't correspond to any
		// real TMDB title (or that our search couldn't match) never got an id.
		if (!film.id) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (${film.release_year}) — could not be resolved in TMDB`
			);
			return false;
		}

		if (currentFilmId != null && film.id === currentFilmId) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (id ${film.id}) — same as the film currently being viewed`
			);
			return false;
		}

		if (excludedFilmIds.includes(film.id)) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (id ${film.id}) — already shown elsewhere on the page`
			);
			return false;
		}

		// Different roadmap suggestions (or a title our search matched
		// differently than expected) can resolve to the same TMDB id.
		if (seenIds.has(film.id)) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (id ${film.id}) — duplicate of an earlier suggestion in this group`
			);
			return false;
		}
		seenIds.add(film.id);

		return true;
	});

	return { resolvedFilms, isLoading };
};
