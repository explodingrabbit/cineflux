'use client';

import type { CSSProperties } from 'react';
import { PathFilmCard, type PathCardFilm } from './PathFilmCard';
import { FilmHoverPanel } from './FilmHoverPanel';
import FilmPreviewLayer from './FilmPreviewLayer';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import SectionHeader from './SectionHeader';
import { watchlistEntryFromSuggestion, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import { useHoverPanelFilm } from '@/lib/hooks/useFilmHoverPanel';
import { useFilmPreview } from '@/lib/hooks/useFilmPreview';
import styles from './PathSection.module.css';

type SectionStyle = CSSProperties & { '--section-accent'?: string };

type PathSectionProps<Film extends PathCardFilm> = {
	eyebrow?: string;
	// Without one, the eyebrow serves as the heading.
	title?: string;
	titleId?: string;
	headingLevel?: 2 | 3;
	explanation?: string;
	films: Film[];
	isLoading: boolean;
	// Set as data-category on the section.
	category?: string;
	// Any CSS colour. Tints the reason in the section's hover panel and
	// previews.
	accentColor?: string;
	// Defaults to setting the film's status on the watchlist. fullEntry: what
	// to save for a film that isn't on it, from a preview's loaded details.
	onStatusChange?: (film: Film, next: WatchStatus | undefined, fullEntry?: WatchlistEntry) => void;
};

// A titled, explained strip of film cards. Hovering or focusing a film opens
// its hover panel, and clicking it its preview, each giving the film's reason
// when it has one.
const PathSection = <Film extends PathCardFilm>({
	eyebrow,
	title,
	titleId,
	headingLevel = 3,
	explanation,
	films,
	isLoading,
	category,
	accentColor,
	onStatusChange,
}: PathSectionProps<Film>) => {
	const { watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { highlighted, onHighlightChange, holdOff } = useHoverPanelFilm();
	const { preview, shown: shownPreview, isClosing: isPreviewClosing, open: openPreview, close: closePreview, closed: previewClosed } = useFilmPreview(holdOff);

	if (!isLoading && films.length === 0) return null;

	const changeStatus = (film: Film, next: WatchStatus | undefined, fullEntry?: WatchlistEntry) => {
		if (onStatusChange) onStatusChange(film, next, fullEntry);
		else setWatchStatus(film.id, next, () => fullEntry ?? watchlistEntryFromSuggestion(film));
	};

	const previewFilm = shownPreview ? films.find(film => film.id === shownPreview.filmId) : undefined;
	let previewLayer = null;
	if (shownPreview && previewFilm) {
		previewLayer = (
			<FilmPreviewLayer
				preview={shownPreview}
				film={{
					id: previewFilm.id,
					title: previewFilm.title,
					year: Number(previewFilm.release_year) || null,
					posterPath: previewFilm.poster_path || null,
					reason: previewFilm.reason,
				}}
				status={watchStatus(previewFilm.id)}
				onStatusChange={(next, fullEntry) => changeStatus(previewFilm, next, fullEntry)}
				onClose={closePreview}
				isClosing={isPreviewClosing}
				onClosed={previewClosed}
			/>
		);
	}

	const sectionStyle = accentColor ? ({ '--section-accent': accentColor } as SectionStyle) : undefined;

	return (
		<div className={styles.path} data-category={category} style={sectionStyle}>
			<div className={explanation ? styles.pathHeader : styles.pathHeaderBare}>
				<SectionHeader
					eyebrow={eyebrow}
					title={title}
					titleId={titleId}
					headingLevel={headingLevel}
					titleAside={isLoading ? undefined : `${films.length} ${films.length === 1 ? 'film' : 'films'}`}
				/>
			</div>
			{explanation && <p className={styles.pathExplanation}>{explanation}</p>}
			{isLoading ? (
				<LoadingIndicator />
			) : (
				<HorizontalScrollRow className={styles.pathFilmsStrip}>
					{films.map(film => (
						<PathFilmCard
							key={film.id}
							film={film}
							status={watchStatus(film.id)}
							onStatusChange={next => changeStatus(film, next)}
							onHighlightChange={onHighlightChange}
							onOpenPreview={openPreview}
							isPreviewed={preview?.mode === 'panel' && preview.filmId === film.id}
						/>
					))}
				</HorizontalScrollRow>
			)}
			<FilmHoverPanel highlighted={preview ? null : highlighted} />
			{previewLayer}
		</div>
	);
};

export default PathSection;
