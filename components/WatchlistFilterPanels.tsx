'use client';

import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import type { MoodPoleCounts, ProviderCount, WatchlistFilters } from '@/lib/watchlist';
import Button from './Button';
import GenreFilterPanel from './GenreFilterPanel';
import MoodFilterPanel from './MoodFilterPanel';
import ProviderFilterPanel from './ProviderFilterPanel';
import styles from './WatchlistFilterPanels.module.css';

type WatchlistFilterPanelsProps = {
	filters: WatchlistFilters;
	onFiltersChange: (change: Partial<WatchlistFilters>) => void;
	moodCounts: MoodPoleCounts;
	genreCounts: Array<{ name: string; count: number }>;
	providerCounts: ProviderCount[];
	matchCount: number;
	totalCount: number;
	// Films no mood pick can match yet. 0 hides the line.
	unscoredCount: number;
	// "Show N films" — closes the dialog this is rendered inside.
	onConfirm: () => void;
};

// The Mood/Genre/Watch-providers panel stack plus its scrollable body and
// sticky "N of M films match" footer.
export default function WatchlistFilterPanels({
	filters,
	onFiltersChange,
	moodCounts,
	genreCounts,
	providerCounts,
	matchCount,
	totalCount,
	unscoredCount,
	onConfirm,
}: WatchlistFilterPanelsProps) {
	const { ref: bodyRef, atStart, atEnd } = useScrollEdges<HTMLDivElement>('y');

	return (
		<>
			<div className={styles.body} ref={bodyRef} data-at-start={atStart} data-at-end={atEnd}>
				<MoodFilterPanel filter={filters.mood} onChange={mood => onFiltersChange({ mood })} counts={moodCounts} />
				<GenreFilterPanel genreCounts={genreCounts} selected={filters.genre} onChange={genre => onFiltersChange({ genre })} />
				<ProviderFilterPanel
					providerCounts={providerCounts}
					filter={filters.provider}
					onChange={provider => onFiltersChange({ provider })}
				/>
			</div>
			<div className={styles.footer}>
				<span className={styles.footerCount}>
					<span>{matchCount} of {totalCount} films match</span>
					{unscoredCount > 0 && <span>{unscoredCount} not scored for mood yet</span>}
				</span>
				<Button commit onClick={onConfirm}>
					Show {matchCount} films
				</Button>
			</div>
		</>
	);
}
