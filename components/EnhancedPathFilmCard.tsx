'use client';

import useSWR from 'swr';
import { PathFilm, PathFilmCard } from './PathFilmCard';

type EnhancedPathFilmCardProps = {
	film: PathFilm;
};

const fetcher = (url: string) => fetch(url).then(res => res.json());

const EnhancedPathFilmCard = ({ film }: EnhancedPathFilmCardProps) => {
	const { data } = useSWR(
		film.id && film.poster_path ? null : `/api/film/search?q=${encodeURIComponent(film.title)}&year=${film.release_year}`,
		fetcher,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000, // 1 minute
		}
	);

	// If we already have the data, use it; otherwise use search result
	const enhancedFilm: PathFilm = data?.results?.[0] ? {
		...film,
		id: data.results[0].id,
		poster_path: data.results[0].poster_path,
		backdrop_path: data.results[0].backdrop_path
	} : film;

	return <PathFilmCard film={enhancedFilm} />;
};

export default EnhancedPathFilmCard;
