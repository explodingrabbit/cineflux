'use client';

import { memo, useDeferredValue, useMemo, useState } from 'react';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import {
	EMPTY_GENRE_FILTER,
	type GenreFilter,
	type MoodFilter,
	type QueueSortMode,
	type WatchlistEntry,
	type WatchStatus,
} from '@/lib/watchlist';
import { deriveSearchedSortedQueue } from '@/lib/watchlist/queue';
import StaleContent from './StaleContent';
import WatchlistGrid from './WatchlistGrid';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

type WatchlistResultsSectionProps = {
	watchlist: WatchlistEntry[];
	moodFilter: MoodFilter;
	genreFilter?: GenreFilter;
	// Mood/genre/provider-filtered already, by the caller. This grid only
	// ever needs to search and sort it further, so it doesn't re-derive the
	// same filtered set itself.
	queueBeforeSearch: WatchlistEntry[];
	// A film marked watched through this grid stays in queueBeforeSearch —
	// the caller owns the pending-ids set that keeps it there.
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Memoised so a re-render of the page that doesn't change these props skips
// the whole grid.
export default memo(function WatchlistResultsSection({
	watchlist,
	moodFilter,
	genreFilter = EMPTY_GENRE_FILTER,
	queueBeforeSearch,
	onStatusChange,
}: WatchlistResultsSectionProps) {
	const [sortMode, setSortMode] = useState<QueueSortMode>('best');
	const [searchQuery, setSearchQuery] = useState('');
	// The input itself stays bound to the raw, instant value so typing never
	// feels laggy — only the actual filtering below reacts to the debounced
	// value.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);

	// Deferred so the filter controls respond before a large grid has caught
	// up. Filter state is a synchronous external store, so the caller can't
	// use a transition instead. All three must lag together: the card tags
	// read the filters, so deferring only the queue would still re-render
	// every card in the urgent pass.
	const deferredQueueBeforeSearch = useDeferredValue(queueBeforeSearch);
	const deferredMoodFilter = useDeferredValue(moodFilter);
	const deferredGenreFilter = useDeferredValue(genreFilter);
	const isStale =
		deferredQueueBeforeSearch !== queueBeforeSearch ||
		deferredMoodFilter !== moodFilter ||
		deferredGenreFilter !== genreFilter;

	const { queue } = useMemo(
		() => deriveSearchedSortedQueue(deferredQueueBeforeSearch, deferredMoodFilter, debouncedSearchQuery, sortMode),
		[deferredQueueBeforeSearch, deferredMoodFilter, debouncedSearchQuery, sortMode]
	);

	return (
		<section className={styles.section}>
			<WatchlistSearchSortBar
				searchQuery={searchQuery}
				onSearchChange={setSearchQuery}
				queueBeforeSearchCount={queueBeforeSearch.length}
				matchCount={queue.length}
				totalCount={watchlist.length}
				sortMode={sortMode}
				onSortChange={setSortMode}
			/>
			<StaleContent isStale={isStale}>
				{queue.length === 0 ? (
					<p className={styles.empty}>No films match. Try a different search or filter.</p>
				) : (
					<WatchlistGrid
						entries={queue}
						moodFilter={deferredMoodFilter}
						genreFilter={deferredGenreFilter}
						onStatusChange={onStatusChange}
					/>
				)}
			</StaleContent>
		</section>
	);
});
