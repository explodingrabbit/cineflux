'use client';

import { PathFilmCard, type ResolvedPathFilm } from './PathFilmCard';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';
import HorizontalScrollRow from './HorizontalScrollRow';
import LoadingIndicator from './LoadingIndicator';
import SectionHeader from './SectionHeader';
import { usePathFilmHighlight } from '@/lib/hooks/usePathFilmHighlight';
import { watchlistEntryFromSuggestion, type WatchStatus } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './PathSection.module.css';

type PathSectionProps = {
	eyebrow?: string;
	title: string;
	titleId?: string;
	headingLevel?: 2 | 3;
	explanation: string;
	films: ResolvedPathFilm[];
	isLoading: boolean;
	// Set as data-category on the section.
	category?: string;
	// Defaults to setting the film's status on the watchlist.
	onStatusChange?: (film: ResolvedPathFilm, next: WatchStatus | undefined) => void;
};

// A titled, explained strip of film cards, each with a reason shown in the
// reason panel on hover or focus.
const PathSection = ({
	eyebrow,
	title,
	titleId,
	headingLevel = 3,
	explanation,
	films,
	isLoading,
	category,
	onStatusChange,
}: PathSectionProps) => {
	const { watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { highlighted, onHighlightChange } = usePathFilmHighlight();

	if (!isLoading && films.length === 0) return null;

	const changeStatus = (film: ResolvedPathFilm, next: WatchStatus | undefined) => {
		if (onStatusChange) onStatusChange(film, next);
		else setWatchStatus(film.id, next, () => watchlistEntryFromSuggestion(film));
	};

	return (
		<div className={styles.path} data-category={category}>
			<div className={styles.pathHeader}>
				<SectionHeader
					eyebrow={eyebrow}
					title={title}
					titleId={titleId}
					headingLevel={headingLevel}
					titleAside={isLoading ? undefined : `${films.length} ${films.length === 1 ? 'film' : 'films'}`}
				/>
			</div>
			<p className={styles.pathExplanation}>{explanation}</p>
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
						/>
					))}
				</HorizontalScrollRow>
			)}
			<PathFilmReasonPanel highlighted={highlighted} />
		</div>
	);
};

export default PathSection;
