import Image from 'next/image';
import Link from 'next/link';
import styles from './PathFilmCard.module.css';

interface PathFilm {
	title: string;
	release_year: string;
	reason: string;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
}

interface PathFilmCardProps {
	film: PathFilm;
	index: number;
}

const getFilmPosterUrl = (posterPath: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w342${posterPath}`;
};

export const PathFilmCard = ({ film, index }: PathFilmCardProps) => {
	if (film.id) {
		return (
			<Link
				key={index}
				href={`/film/${film.id}`}
				target="_blank"
				rel="noopener noreferrer"
				className={styles.pathFilmCard}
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
					<span className={styles.pathFilmYear}>({film.release_year})</span>
					<p className={styles.pathFilmReason}>{film.reason}</p>
				</div>
			</Link>
		);
	}

	return (
		<div key={index} className={styles.pathFilmCard}>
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
				<span className={styles.pathFilmYear}>({film.release_year})</span>
				<p className={styles.pathFilmReason}>{film.reason}</p>
			</div>
		</div>
	);
};
