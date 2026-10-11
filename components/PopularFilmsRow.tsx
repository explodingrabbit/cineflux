'use client';

import { useId } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { usePopularFilms } from '@/lib/hooks/usePopularFilms';
import HorizontalScrollRow from './HorizontalScrollRow';
import PosterCard from './PosterCard';
import styles from './PopularFilmsRow.module.css';

const MAX_FILMS = 10;
// Roughly how many cards fit across before scrolling — these load eagerly,
// and the same number of placeholders hold the space while fetching.
const ABOVE_FOLD_COUNT = 4;
const POSTER_SIZES = '(max-width: 640px) 45vw, 184px';

// "Or start with a popular film": a scrolling strip of poster-only cards for
// a first-time visitor to jump straight into, under the landing page's
// search. Shares usePopularFilms' cached request with the search's own
// suggestions. The caller's className places it (e.g. spacing from the
// search).
export default function PopularFilmsRow({ className }: { className?: string }) {
	const labelId = useId();
	const { films, isLoading, error } = usePopularFilms(true);
	// A placeholder poster would look broken among real ones.
	const withPosters = films.filter(film => film.poster_path).slice(0, MAX_FILMS);

	if (error || (!isLoading && withPosters.length === 0)) return null;

	return (
		<section className={`${styles.section} ${className ?? ''}`} aria-labelledby={labelId}>
			<span id={labelId} className={styles.label}>Or start with a popular film</span>
			{isLoading ? (
				<div className={styles.strip} aria-hidden="true">
					<ul className={styles.list}>
						{Array.from({ length: ABOVE_FOLD_COUNT }, (_, i) => (
							<li key={i} className={styles.placeholder} />
						))}
					</ul>
				</div>
			) : (
				<HorizontalScrollRow className={styles.strip}>
					<ul className={styles.list}>
						{withPosters.map((film, i) => (
							<li key={film.id} className={styles.item}>
								<PosterCard
									href={buildFilmPath(film.id, film.title ?? '')}
									title={film.title ?? ''}
									posterPath={film.poster_path ?? null}
									posterSizes={POSTER_SIZES}
									priority={i < ABOVE_FOLD_COUNT}
								/>
							</li>
						))}
					</ul>
				</HorizontalScrollRow>
			)}
		</section>
	);
}
