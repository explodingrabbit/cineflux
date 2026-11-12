import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import type { WatchStatus } from '@/lib/watchlist';
import { useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import PosterCard from './PosterCard';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm;

export type ResolvedPathFilm = PathFilm & { id: number };

// Without a reason, the hover panel shows the film's details alone.
export type PathCardFilm = Omit<ResolvedPathFilm, 'reason'> & { reason?: string };

type PathFilmCardProps = {
	film: PathCardFilm;
	status: WatchStatus | undefined;
	onStatusChange: (next: WatchStatus | undefined) => void;
	onHighlightChange: HoverPanelChangeHandler;
}

// A PosterCard with the film's title and year under the poster.
export const PathFilmCard = ({ film, status, onStatusChange, onHighlightChange }: PathFilmCardProps) => {
	const hoverPanelTrigger = useHoverPanelTrigger(film.id, film.reason, onHighlightChange);

	return (
		<PosterCard
			href={buildFilmPath(film.id, film.title)}
			title={film.title}
			posterPath={film.poster_path || null}
			posterClassName={styles.pathFilmPoster}
			status={status}
			onStatusChange={onStatusChange}
			className={styles.pathFilmCard}
			{...hoverPanelTrigger}
		>
			<div className={styles.pathFilmInfo}>
				<h4 className={styles.pathFilmTitle}>{film.title}</h4>
				<span className={styles.pathFilmYear}>{film.release_year}</span>
			</div>
		</PosterCard>
	);
};
