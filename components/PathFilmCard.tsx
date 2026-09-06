import { useId, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { SuggestionFilm, SuggestionBasis } from '@/lib/suggestions/suggestion-types';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm; // keep the local name so other components' imports don't need to change

export type ResolvedPathFilm = PathFilm & { id: number };

export type HoveredPathFilm = { anchorName: string; reason: string; basis?: SuggestionBasis };

type PathFilmCardProps = {
	film: ResolvedPathFilm;
	onHoverChange: (hovered: HoveredPathFilm | null) => void;
}

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

const getFilmPosterUrl = (posterPath: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w342${posterPath}`;
};

export const PathFilmCard = ({ film, onHoverChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;

	return (
		<Link
			href={`/film/${film.id}`}
			className={styles.pathFilmCard}
			style={cardStyle}
			onMouseEnter={() => onHoverChange({ anchorName, reason: film.reason, basis: film.basis })}
			onMouseLeave={() => onHoverChange(null)}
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
