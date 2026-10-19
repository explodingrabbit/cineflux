'use client';

import { memo, useDeferredValue, useMemo, useState } from 'react';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { isMoodFilterActive, type QueueSortMode, type WatchlistEntry, type WatchlistFilters, type WatchStatus } from '@/lib/watchlist';
import { deriveSearchedSortedQueue } from '@/lib/watchlist/queue';
import InfoNote from './InfoNote';
import StaleContent from './StaleContent';
import TextButton from './TextButton';
import UnscoredFilmsGroup from './UnscoredFilmsGroup';
import WatchlistGrid from './WatchlistGrid';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

type WatchlistResultsSectionProps = {
	watchlist: WatchlistEntry[];
	filters: WatchlistFilters;
	// Mood/genre/provider-filtered already, by the caller. This grid only
	// ever needs to search and sort it further, so it doesn't re-derive the
	// same filtered set itself.
	queueBeforeSearch: WatchlistEntry[];
	// Queued films the genre/provider filters let through but no mood pick
	// can match, for lack of a score.
	unscoredQueue: WatchlistEntry[];
	// A film marked watched through this grid stays in queueBeforeSearch —
	// the caller keeps it there as just watched.
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Memoised so a re-render of the page that doesn't change these props skips
// the whole grid.
export default memo(function WatchlistResultsSection({
	watchlist,
	filters,
	queueBeforeSearch,
	unscoredQueue,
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
	// use a transition instead. The queue and filters must lag together: the
	// card tags read the filters, so deferring only the queue would still
	// re-render every card in the urgent pass.
	const deferredQueueBeforeSearch = useDeferredValue(queueBeforeSearch);
	const deferredUnscoredQueue = useDeferredValue(unscoredQueue);
	const deferredFilters = useDeferredValue(filters);
	const isStale = deferredQueueBeforeSearch !== queueBeforeSearch
		|| deferredUnscoredQueue !== unscoredQueue
		|| deferredFilters !== filters;

	const queue = useMemo(
		() => deriveSearchedSortedQueue(deferredQueueBeforeSearch, debouncedSearchQuery, sortMode),
		[deferredQueueBeforeSearch, debouncedSearchQuery, sortMode]
	);

	const [isUnscoredShown, setIsUnscoredShown] = useState(false);
	const unscored = useMemo(
		() => deriveSearchedSortedQueue(deferredUnscoredQueue, debouncedSearchQuery, sortMode),
		[deferredUnscoredQueue, debouncedSearchQuery, sortMode]
	);
	// Without a mood pick, unscored films are already among the results.
	const hasUnscored = isMoodFilterActive(deferredFilters.mood) && unscored.length > 0;
	const isOne = unscored.length === 1;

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
				{hasUnscored && !isUnscoredShown && (
					<InfoNote action={<TextButton onClick={() => setIsUnscoredShown(true)}>Show {isOne ? 'it' : 'them'}</TextButton>}>
						{unscored.length} {isOne ? "film hasn't" : "films haven't"} been scored for mood yet, so {isOne ? "it's" : "they're"} not in these results.
					</InfoNote>
				)}
				{queue.length === 0 ? (
					<p className={styles.empty}>No films match. Try a different search or filter.</p>
				) : (
					<WatchlistGrid
						entries={queue}
						filters={deferredFilters}
						onStatusChange={onStatusChange}
					/>
				)}
				{hasUnscored && isUnscoredShown && (
					<UnscoredFilmsGroup
						entries={unscored}
						filters={deferredFilters}
						onHide={() => setIsUnscoredShown(false)}
						onStatusChange={onStatusChange}
					/>
				)}
			</StaleContent>
		</section>
	);
});
