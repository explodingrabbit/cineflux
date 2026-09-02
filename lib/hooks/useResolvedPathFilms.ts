'use client';

import useSWR from 'swr';
import type { PathFilm, ResolvedPathFilm } from '@/components/PathFilmCard';
import { SearchFilmsResult } from '@/lib/tmdb/search';

const resolveFilm = async (film: PathFilm): Promise<PathFilm> => {
	if (film.id && film.poster_path) return film;

	const res = await fetch(`/api/film/search?q=${encodeURIComponent(film.title)}&year=${film.release_year}`);
	const data: SearchFilmsResult | undefined = await res.json();
	// release_year is not always reliable, so we try to match the title exactly (case-insensitive) instead of filtering by year first.
	const match = data?.results?.find(result => result.title?.toLowerCase() === film.title.toLowerCase());

	return match ? {
		...film,
		id: match.id,
		poster_path: match.poster_path,
		backdrop_path: match.backdrop_path,
		// sometimes the TMDB API returns a release_date that is different from the one in the roadmap suggestion, so we use the release_date from TMDB if available, otherwise we fall back to the release_year from the roadmap suggestion.
		release_year: match.release_date?.split('-')[0] || film.release_year
	} : film;
};

const resolveFilms = async ([, , films]: [string, string, PathFilm[]]): Promise<PathFilm[]> =>
	Promise.all(films.map(resolveFilm));

export const useResolvedPathFilms = (films: PathFilm[], currentFilmId?: number) => {
	const key = films.map(f => `${f.title}|${f.release_year}|${f.id ?? ''}`).join(',');

	const { data, isLoading } = useSWR(
		['resolved-path-films', key, films],
		resolveFilms,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000, // 1 minute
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
