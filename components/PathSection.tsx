'use client';

import type { FilmPath } from '@/lib/film-paths';
import { PathFilmCard } from './PathFilmCard';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import { useResolvedPathFilms } from '@/lib/hooks/useResolvedPathFilms';
import styles from './PathSection.module.css';

type PathSectionProps = {
	path: FilmPath;
	currentFilmId?: number;
};

const PathSection = ({ path, currentFilmId }: PathSectionProps) => {
	const { resolvedFilms, isLoading } = useResolvedPathFilms(path.films, currentFilmId);

	return (
		<div className={styles.path}>
			<div className={styles.pathHeader}>
				<h3 className={styles.pathTitle}>{path.title}</h3>
				{!isLoading && (
					<span className={styles.pathCount}>
						{resolvedFilms.length} {resolvedFilms.length === 1 ? 'film' : 'films'}
					</span>
				)}
			</div>
			<p className={styles.pathExplanation}>{path.explanation}</p>
			{isLoading ? (
				<LoadingIndicator message="Checking films..." />
			) : (
				<HorizontalScrollRow className={styles.pathFilmsStrip} deps={[resolvedFilms.length]}>
					{resolvedFilms.map(film => (
						<PathFilmCard key={film.id} film={film} />
					))}
				</HorizontalScrollRow>
			)}
		</div>
	);
};

export default PathSection;
