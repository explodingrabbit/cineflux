import { useId, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm; // keep the local name so other components' imports don't need to change

export type ResolvedPathFilm = PathFilm & { id: number };

export type HighlightedPathFilm = { anchorName: string; reason: string };

type PathFilmCardProps = {
	film: ResolvedPathFilm;
	onHighlightChange: (highlighted: HighlightedPathFilm | null) => void;
}

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

const getFilmPosterUrl = (posterPath: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w342${posterPath}`;
};

export const PathFilmCard = ({ film, onHighlightChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;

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
			<div className={styles.pathFilmPoster}>
				<Image
					src={getFilmPosterUrl(film.poster_path || null)}
					alt={film.title}
					width={200}
					height={300}
					className={styles.pathFilmImage}
				/>
			</div>
			<div className={styles.pathFilmInfo}>
				<h4 className={styles.pathFilmTitle}>{film.title}</h4>
				<span className={styles.pathFilmYear}>{film.release_year}</span>
			</div>
		</Link>
	);
};
