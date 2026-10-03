'use client';

import { useWatchlist, useWatchlistMoodFilter } from '@/lib/watchlist';
import { useWatchlistPanel } from '@/lib/hooks/useWatchlistPanel';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';
import styles from './WatchlistDiscoverySection.module.css';

// Shown on the landing page only for a returning user — someone who's
// already saved something to their watchlist. A first-time visitor sees
// nothing here and the page is unchanged for them.
export default function WatchlistDiscoverySection() {
	const { watchlist } = useWatchlist();
	const [moodFilter, setMoodFilter] = useWatchlistMoodFilter();
	const { open: openWatchlistPanel } = useWatchlistPanel();

	if (watchlist.length === 0) return null;

	return (
		<div className={styles.wrapper}>
			<WatchlistMoodFilterBar
				moodFilter={moodFilter}
				onChange={setMoodFilter}
				onMoreFilters={() => openWatchlistPanel('filters')}
			/>
			<WatchlistResultsSection watchlist={watchlist} moodFilter={moodFilter} />
		</div>
	);
}
