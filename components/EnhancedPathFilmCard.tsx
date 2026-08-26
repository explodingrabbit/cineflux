'use client';

import useSWR from 'swr';
import { PathFilm, PathFilmCard } from './PathFilmCard';

type EnhancedPathFilmCardProps = {
	film: PathFilm;
	currentFilmId?: number;
};

const fetcher = (url: string) => fetch(url).then(res => res.json());

const EnhancedPathFilmCard = ({ film, currentFilmId }: EnhancedPathFilmCardProps) => {
	const { data, isLoading } = useSWR(
		film.id && film.poster_path ? null : `/api/film/search?q=${encodeURIComponent(film.title)}&year=${film.release_year}`,
		fetcher,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000, // 1 minute
		}
	);

	// A search is in flight for this film — don't commit to showing or
	// hiding it until we know whether it resolves.
	if (isLoading) return null;

	// If we already have the data, use it; otherwise use search result
	const enhancedFilm: PathFilm = data?.results?.[0] ? {
		...film,
		id: data.results[0].id,
		poster_path: data.results[0].poster_path,
		backdrop_path: data.results[0].backdrop_path
	} : film;

	// Suggestions the roadmap generated but that don't correspond to any
	// real TMDB title (or that our search couldn't match) never got an id.
	// Keep the underlying data as-is — just don't render a card for it.
	if (!enhancedFilm.id) {
		console.info(
			`[film-suggestions] filtered "${film.title}" (${film.release_year}) — could not be resolved in TMDB`
		);
		return null;
	}

	if (currentFilmId != null && enhancedFilm.id === currentFilmId) {
		console.info(
			`[film-suggestions] filtered "${enhancedFilm.title}" (id ${enhancedFilm.id}) — same as the film currently being viewed`
		);
		return null;
	}

	return <PathFilmCard film={enhancedFilm} />;
};

export default EnhancedPathFilmCard;
