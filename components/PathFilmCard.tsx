import { useId, type CSSProperties } from 'react';
import Link from 'next/link';
import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import type { WatchStatus } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import WatchStatusToggle from './WatchStatusToggle';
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

// The link and the watch-status toggle are siblings inside the card, not
// one nested in the other — a button inside an <a> is invalid HTML. Hover
// and focus handlers sit on the card itself (focus events bubble in React),
// so the reason panel shows for either.
export const PathFilmCard = ({ film, status, onStatusChange, onHighlightChange }: PathFilmCardProps) => {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const cardStyle = { '--card-anchor': anchorName } as AnchorCardStyle;

	return (
		<div
			className={styles.pathFilmCard}
			style={cardStyle}
			onMouseEnter={() => onHighlightChange({ anchorName, reason: film.reason })}
			onMouseLeave={() => onHighlightChange(null)}
			onFocus={() => onHighlightChange({ anchorName, reason: film.reason })}
			onBlur={() => onHighlightChange(null)}
		>
			<Link href={buildFilmPath(film.id, film.title)} className={styles.pathFilmLink}>
				<FilmPoster
					posterPath={film.poster_path || null}
					alt={film.title}
					width={200}
					height={300}
					posterSize={342}
					dimmed={status === 'watched'}
					className={styles.pathFilmPoster}
				/>
				<div className={styles.pathFilmInfo}>
					<h4 className={styles.pathFilmTitle}>{film.title}</h4>
					<span className={styles.pathFilmYear}>{film.release_year}</span>
				</div>
			</Link>
			<WatchStatusToggle
				status={status}
				variant="full"
				title={film.title}
				onChange={onStatusChange}
				className={styles.statusToggle}
			/>
		</div>
	);
};
