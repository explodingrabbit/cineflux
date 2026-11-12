'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { PathFilmCard, type HighlightedPathFilm, type PathCardFilm } from './PathFilmCard';
import { FilmHoverPanel } from './FilmHoverPanel';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import SectionHeader from './SectionHeader';
import { watchlistEntryFromSuggestion, type WatchStatus } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './PathSection.module.css';

const HIGHLIGHT_HIDE_DELAY_MS = 100;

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
	// Any CSS colour. Tints the reason in the section's hover panel.
	accentColor?: string;
	// Defaults to setting the film's status on the watchlist.
	onStatusChange?: (film: Film, next: WatchStatus | undefined) => void;
};

// A titled, explained strip of film cards. Hovering or focusing a film opens
// its hover panel, which gives the film's reason when it has one.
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
	const [highlighted, setHighlighted] = useState<HighlightedPathFilm | null>(null);
	const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const handleHighlightChange = useCallback((next: HighlightedPathFilm | null) => {
		if (hideTimeoutRef.current) {
			clearTimeout(hideTimeoutRef.current);
			hideTimeoutRef.current = null;
		}
		if (next) {
			setHighlighted(next);
		} else {
			hideTimeoutRef.current = setTimeout(() => setHighlighted(null), HIGHLIGHT_HIDE_DELAY_MS);
		}
	}, []);

	useEffect(() => () => {
		if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
	}, []);

	if (!isLoading && films.length === 0) return null;

	const changeStatus = (film: Film, next: WatchStatus | undefined) => {
		if (onStatusChange) onStatusChange(film, next);
		else setWatchStatus(film.id, next, () => watchlistEntryFromSuggestion(film));
	};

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
							onHighlightChange={handleHighlightChange}
						/>
					))}
				</HorizontalScrollRow>
			)}
			<FilmHoverPanel highlighted={highlighted} />
		</div>
	);
};

export default PathSection;
