'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DISPLAY_KIND_LABELS, getDisplayKind, type SuggestionGroup } from '@/lib/suggestions/types';
import { PathFilmCard, type HoveredPathFilm } from './PathFilmCard';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import { useResolvedPathFilms } from '@/lib/hooks/useResolvedPathFilms';
import styles from './PathSection.module.css';

const HOVER_HIDE_DELAY_MS = 100;

type PathSectionProps = {
	path: SuggestionGroup;
	currentFilmId?: number;
};

const PathSection = ({ path, currentFilmId }: PathSectionProps) => {
	const { resolvedFilms, isLoading } = useResolvedPathFilms(path.films, currentFilmId);
	const [hovered, setHovered] = useState<HoveredPathFilm | null>(null);
	const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const handleHoverChange = useCallback((next: HoveredPathFilm | null) => {
		if (hideTimeoutRef.current) {
			clearTimeout(hideTimeoutRef.current);
			hideTimeoutRef.current = null;
		}
		if (next) {
			setHovered(next);
		} else {
			hideTimeoutRef.current = setTimeout(() => setHovered(null), HOVER_HIDE_DELAY_MS);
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

	const eyebrow = DISPLAY_KIND_LABELS[getDisplayKind(path)];
	// Thematic's eyebrow (a fixed axis) and title (a model-written specific
	// angle) always differ. Lineage has no such second axis — its title is
	// also a fixed category label — so eyebrow and title end up identical;
	// showing the same text twice adds nothing, so skip the eyebrow then.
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
				<HorizontalScrollRow className={styles.pathFilmsStrip} deps={[resolvedFilms.length]}>
					{resolvedFilms.map(film => (
						<PathFilmCard key={film.id} film={film} onHoverChange={handleHoverChange} />
					))}
				</HorizontalScrollRow>
			)}
			<PathFilmReasonPanel hovered={hovered} />
		</div>
	);
};

export default PathSection;
