'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SuggestionGroup } from '@/lib/suggestions/suggestion-types';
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

	// AI-suggested titles that don't resolve against TMDB search (or, for the
	// canonical category, get filtered as not really being a film — e.g. a
	// cited novel) are dropped by useResolvedPathFilms. If that empties the
	// whole group, there's nothing worth showing — render nothing rather
	// than a header/explanation over an empty strip.
	if (!isLoading && resolvedFilms.length === 0) return null;

	return (
		<div className={styles.path} data-category={path.category}>
			{path.category === 'canonical' && (
				<span className={styles.pathEyebrow}>Canonical</span>
			)}
			<div className={styles.pathHeader}>
				<h3 className={styles.pathTitle}>{path.title}</h3>
				{!isLoading && (
					<span className={styles.pathCount}>
						{resolvedFilms.length} {resolvedFilms.length === 1 ? 'film' : 'films'}
					</span>
				)}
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
