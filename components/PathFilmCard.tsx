import type { SuggestionFilm } from '@/lib/suggestions/types';
import { buildFilmPath } from '@/lib/film-routes';
import type { WatchStatus } from '@/lib/watchlist';
import { useAnchorName, useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import { previewLinkProps, type OpenFilmPreviewHandler } from '@/lib/hooks/useFilmPreview';
import FilmCaption from './FilmCaption';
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
	onOpenPreview: OpenFilmPreviewHandler;
	// Its preview is open beside it.
	isPreviewed: boolean;
}

// A PosterCard with the film's title and year under the poster. A click
// previews the film.
export const PathFilmCard = ({ film, status, onStatusChange, onHighlightChange, onOpenPreview, isPreviewed }: PathFilmCardProps) => {
	const anchorName = useAnchorName();
	const hoverPanelTrigger = useHoverPanelTrigger(film.id, film.reason, onHighlightChange, anchorName);

	return (
		<PosterCard
			href={buildFilmPath(film.id, film.title)}
			title={film.title}
			posterPath={film.poster_path || null}
			posterClassName={styles.pathFilmPoster}
			status={status}
			onStatusChange={onStatusChange}
			linkProps={previewLinkProps(film.id, link => onOpenPreview(film.id, anchorName, link))}
			isHighlighted={isPreviewed}
			className={styles.pathFilmCard}
			{...hoverPanelTrigger}
		>
			<FilmCaption title={film.title} meta={film.release_year} titleAs="h4" />
		</PosterCard>
	);
};
