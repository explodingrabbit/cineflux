import { useId, type CSSProperties } from 'react';
import Link from 'next/link';
import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import { useWatchlist } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm; // keep the local name so other components' imports don't need to change

export type ResolvedPathFilm = PathFilm & { id: number };

export type HighlightedPathFilm = { anchorName: string; reason: string };

type PathFilmCardProps = {
	film: ResolvedPathFilm;
	onHighlightChange: (highlighted: HighlightedPathFilm | null) => void;
}

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

export const PathFilmCard = ({ film, onHighlightChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;
	const { isInWatchlist, isWatched } = useWatchlist();
	const status = !isInWatchlist(film.id) ? undefined : isWatched(film.id) ? 'watched' : 'toWatch';

	return (
		<Link
			href={buildFilmPath(film.id, film.title)}
			className={styles.pathFilmCard}
			style={cardStyle}
			onMouseEnter={() => onHighlightChange({ anchorName, reason: film.reason })}
			onMouseLeave={() => onHighlightChange(null)}
			onFocus={() => onHighlightChange({ anchorName, reason: film.reason })}
			onBlur={() => onHighlightChange(null)}
		>
			<FilmPoster
				posterPath={film.poster_path || null}
				alt={film.title}
				width={200}
				height={300}
				posterSize={342}
				status={status}
				className={styles.pathFilmPoster}
			/>
			<div className={styles.pathFilmInfo}>
				<h4 className={styles.pathFilmTitle}>{film.title}</h4>
				<span className={styles.pathFilmYear}>{film.release_year}</span>
			</div>
		</Link>
	);
};
