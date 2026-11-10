import { useId, type CSSProperties } from 'react';
import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import type { WatchStatus } from '@/lib/watchlist';
import PosterCard from './PosterCard';
import styles from './PathFilmCard.module.css';

export type PathFilm = SuggestionFilm;

export type ResolvedPathFilm = PathFilm & { id: number };

// Without a reason, the card raises no reason panel.
export type PathCardFilm = Omit<ResolvedPathFilm, 'reason'> & { reason?: string };

export type HighlightedPathFilm = {
	anchorName: string;
	reason: string;
	filmId: number;
	// Present when the reason panel, rather than the card, carries the film's
	// title and year.
	title?: string;
	year?: string;
};

type PathFilmCardProps = {
	film: PathCardFilm;
	status: WatchStatus | undefined;
	onStatusChange: (next: WatchStatus | undefined) => void;
	onHighlightChange: (highlighted: HighlightedPathFilm | null) => void;
}

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

// Where a film's title and year show on devices that have the reason panel:
// under the poster ('tile') or in the panel ('panel'). Touch screens have no
// panel, so they keep the title and year under the poster either way.
const TITLE_PLACEMENT = 'tile' as 'tile' | 'panel';

// A PosterCard with the film's title and year under the poster, or in the
// reason panel instead. Hover and focus handlers sit on the card itself
// (focus events bubble in React), so the reason panel shows for the card's
// link and its watch-status controls alike.
export const PathFilmCard = ({ film, status, onStatusChange, onHighlightChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;
	// A card without a reason raises no panel, so it keeps its title either way.
	const titleInPanel = TITLE_PLACEMENT === 'panel' && Boolean(film.reason);

	const highlight = () => {
		if (!film.reason) return;
		onHighlightChange({
			anchorName,
			reason: film.reason,
			filmId: film.id,
			...(titleInPanel ? { title: film.title, year: film.release_year } : {}),
		});
	};
	const unhighlight = () => {
		if (film.reason) onHighlightChange(null);
	};

	return (
		<PosterCard
			href={buildFilmPath(film.id, film.title)}
			title={film.title}
			posterPath={film.poster_path || null}
			posterClassName={styles.pathFilmPoster}
			status={status}
			onStatusChange={onStatusChange}
			className={`${styles.pathFilmCard} ${titleInPanel ? styles.posterOnly : ''}`}
			style={cardStyle}
			onMouseEnter={highlight}
			onMouseLeave={unhighlight}
			onFocus={highlight}
			onBlur={unhighlight}
		>
			<div className={styles.pathFilmInfo}>
				<h4 className={styles.pathFilmTitle}>{film.title}</h4>
				<span className={styles.pathFilmYear}>{film.release_year}</span>
			</div>
		</PosterCard>
	);
};
