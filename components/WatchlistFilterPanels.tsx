'use client';

import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import type { GenreFilter, MoodFilter, ProviderCount, ProviderFilter } from '@/lib/watchlist';
import Button from './Button';
import GenreFilterPanel from './GenreFilterPanel';
import MoodFilterPanel from './MoodFilterPanel';
import ProviderFilterPanel from './ProviderFilterPanel';
import styles from './WatchlistFilterPanels.module.css';

type WatchlistFilterPanelsProps = {
	moodFilter: MoodFilter;
	onMoodChange: (filter: MoodFilter) => void;
	genreFilter: GenreFilter;
	onGenreChange: (filter: GenreFilter) => void;
	genreCounts: Array<{ name: string; count: number }>;
	providerFilter: ProviderFilter;
	onProviderChange: (filter: ProviderFilter) => void;
	providerCounts: ProviderCount[];
	matchCount: number;
	totalCount: number;
	// "Show N films" — the caller decides what that means (switch the
	// Watchlist dialog back to its list view, or close a standalone dialog).
	onConfirm: () => void;
};

// The Mood/Genre/Watch-providers panel stack plus its scrollable body and
// sticky "N of M films match" footer — shared by the Watchlist dialog's own
// filters view and the standalone WatchlistFiltersDialog (opened from the
// returning-user landing page), so the two don't hand-roll the same body/
// footer chrome around the same three panels twice.
export default function WatchlistFilterPanels({
	moodFilter,
	onMoodChange,
	genreFilter,
	onGenreChange,
	genreCounts,
	providerFilter,
	onProviderChange,
	providerCounts,
	matchCount,
	totalCount,
	onConfirm,
}: WatchlistFilterPanelsProps) {
	const { ref: bodyRef, atStart, atEnd } = useScrollEdges<HTMLDivElement>('y');

	return (
		<>
			<div className={styles.body} ref={bodyRef} data-at-start={atStart} data-at-end={atEnd}>
				<MoodFilterPanel filter={moodFilter} onChange={onMoodChange} />
				<GenreFilterPanel genreCounts={genreCounts} selected={genreFilter} onChange={onGenreChange} />
				<ProviderFilterPanel providerCounts={providerCounts} filter={providerFilter} onChange={onProviderChange} />
			</div>
			<div className={styles.footer}>
				<span className={styles.footerCount}>
					{matchCount} of {totalCount} films match
				</span>
				<Button commit onClick={onConfirm}>
					Show {matchCount} films
				</Button>
			</div>
		</>
	);
}
