'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PathFilmCard, type HighlightedPathFilm, type PathCardFilm } from './PathFilmCard';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import SectionHeader from './SectionHeader';
import { watchlistEntryFromSuggestion, type WatchStatus } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './PathSection.module.css';

const HIGHLIGHT_HIDE_DELAY_MS = 100;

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
	// Defaults to setting the film's status on the watchlist.
	onStatusChange?: (film: Film, next: WatchStatus | undefined) => void;
};

// A titled, explained strip of film cards. A film with a reason shows it in
// the reason panel on hover or focus.
const PathSection = <Film extends PathCardFilm>({
	eyebrow,
	title,
	titleId,
	headingLevel = 3,
	explanation,
	films,
	isLoading,
	category,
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

	const hasReasons = films.some(film => film.reason);

	return (
		<div className={styles.path} data-category={category}>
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
			{hasReasons && <PathFilmReasonPanel highlighted={highlighted} />}
		</div>
	);
};

export default PathSection;
