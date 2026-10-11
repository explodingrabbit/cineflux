'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDisplayKind, getEyebrowLabel, type SuggestionGroup } from '@/lib/suggestions/types';
import { PathFilmCard, type HighlightedPathFilm } from './PathFilmCard';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import { useResolvedPathFilms } from '@/lib/hooks/useResolvedPathFilms';
import { watchlistEntryFromSuggestion } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './PathSection.module.css';

const HIGHLIGHT_HIDE_DELAY_MS = 100;

type PathSectionProps = {
	path: SuggestionGroup;
	currentFilmId?: number;
};

const PathSection = ({ path, currentFilmId }: PathSectionProps) => {
	const { resolvedFilms: unorderedFilms, isLoading } = useResolvedPathFilms(path.films, currentFilmId);
	// Display-only — chronological order is meaningful for Lineage (it's
	// literally what the four categories are organized around) but not for
	// Thematic, whose curation order is part of the model's output. Sorting
	// here instead of at generation time means the cached data stays
	// unaffected by this; re-sort logic can change without invalidating or
	// regenerating anything.
	const resolvedFilms = path.category === 'lineage'
		? [...unorderedFilms].sort((a, b) => parseInt(a.release_year, 10) - parseInt(b.release_year, 10))
		: unorderedFilms;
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

	// AI-suggested titles that don't resolve against TMDB search are dropped
	// by useResolvedPathFilms. If that empties the whole group, there's
	// nothing worth showing — render nothing rather than a
	// header/explanation over an empty strip.
	if (!isLoading && resolvedFilms.length === 0) return null;

	const eyebrow = getEyebrowLabel(path);
	// Title is model-written per film for both Thematic and Lineage (and is
	// the person's name for People), so it should always differ from the
	// fixed eyebrow — this is a defensive fallback for the rare case the
	// model echoes the category label back verbatim as its title, to avoid
	// showing the same text twice stacked.
	const showEyebrow = eyebrow.toLowerCase() !== path.title.toLowerCase();

	return (
		<div className={styles.path} data-category={getDisplayKind(path)}>
			<div className={styles.pathHeader}>
				{showEyebrow && <span className={styles.pathEyebrow}>{eyebrow}</span>}
				<div className={styles.pathHeaderRow}>
					<h3 className={styles.pathTitle}>{path.title}</h3>
					{!isLoading && (
						<span className={styles.pathCount}>
							{resolvedFilms.length} {resolvedFilms.length === 1 ? 'film' : 'films'}
						</span>
					)}
				</div>
			</div>
			<p className={styles.pathExplanation}>{path.explanation}</p>
			{isLoading ? (
				<LoadingIndicator />
			) : (
				<HorizontalScrollRow className={styles.pathFilmsStrip}>
					{resolvedFilms.map(film => (
						<PathFilmCard
							key={film.id}
							film={film}
							status={watchStatus(film.id)}
							onStatusChange={next => setWatchStatus(film.id, next, () => watchlistEntryFromSuggestion(film))}
							onHighlightChange={handleHighlightChange}
						/>
					))}
				</HorizontalScrollRow>
			)}
			<PathFilmReasonPanel highlighted={highlighted} />
		</div>
	);
};

export default PathSection;
