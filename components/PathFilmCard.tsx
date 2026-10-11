import { useId, type CSSProperties } from 'react';
import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import type { WatchStatus } from '@/lib/watchlist';
import PosterCard from './PosterCard';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm; // keep the local name so other components' imports don't need to change

export type ResolvedPathFilm = PathFilm & { id: number };

export type HighlightedPathFilm = { anchorName: string; reason: string };

type PathFilmCardProps = {
	film: ResolvedPathFilm;
	status: WatchStatus | undefined;
	onStatusChange: (next: WatchStatus | undefined) => void;
	onHighlightChange: (highlighted: HighlightedPathFilm | null) => void;
}

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

// A PosterCard with the film's title and year under the poster. Hover and
// focus handlers sit on the card itself (focus events bubble in React), so
// the reason panel shows for the card's link and its watch-status controls
// alike.
export const PathFilmCard = ({ film, status, onStatusChange, onHighlightChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;

	return (
		<PosterCard
			href={buildFilmPath(film.id, film.title)}
			title={film.title}
			posterPath={film.poster_path || null}
			posterClassName={styles.pathFilmPoster}
			status={status}
			onStatusChange={onStatusChange}
			className={styles.pathFilmCard}
			style={cardStyle}
			onMouseEnter={() => onHighlightChange({ anchorName, reason: film.reason })}
			onMouseLeave={() => onHighlightChange(null)}
			onFocus={() => onHighlightChange({ anchorName, reason: film.reason })}
			onBlur={() => onHighlightChange(null)}
		>
			<div className={styles.pathFilmInfo}>
				<h4 className={styles.pathFilmTitle}>{film.title}</h4>
				<span className={styles.pathFilmYear}>{film.release_year}</span>
			</div>
		</PosterCard>
	);
};
