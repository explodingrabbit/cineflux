import { useId, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './PathFilmCard.module.css';

export type PathFilm = {
	title: string;
	release_year: string;
	reason: string;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
}

export type ResolvedPathFilm = PathFilm & { id: number };

export type HoveredPathFilm = { anchorName: string; reason: string };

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
			onMouseEnter={() => onHoverChange({ anchorName, reason: film.reason })}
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
