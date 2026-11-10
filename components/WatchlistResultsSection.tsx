'use client';

import { memo, useDeferredValue, useMemo, useState } from 'react';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import {
	isMatchRankingActive,
	isMoodFilterActive,
	QUEUE_SORT_OPTIONS,
	QUEUE_SORT_OPTIONS_WITHOUT_BEST,
	type QueueSortMode,
	type WatchlistEntry,
	type WatchlistFilters,
	type WatchStatus,
} from '@/lib/watchlist';
import { deriveSearchedSortedQueue } from '@/lib/watchlist/queue';
import LoadMoreFooter from './LoadMoreFooter';
import StaleContent from './StaleContent';
import UnscoredFilmsGroup from './UnscoredFilmsGroup';
import WatchlistGrid from './WatchlistGrid';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

// Divides evenly into the grid's 6, 4 and 2 columns.
const RESULTS_PAGE_SIZE = 10;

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
	const [chosenSort, setChosenSort] = useState<QueueSortMode | null>(null);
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

	// Best match is the default and is only offered while a filter can rank, so
	// without one the grid falls back to recently added. A sort the visitor
	// picked stays through filter changes, apart from best match itself.
	const canRankByMatch = isMatchRankingActive(deferredFilters);
	const wantedSort = chosenSort ?? 'best';
	const sortMode: QueueSortMode = wantedSort === 'best' && !canRankByMatch ? 'added' : wantedSort;

	const queue = useMemo(
		() => deriveSearchedSortedQueue(deferredQueueBeforeSearch, debouncedSearchQuery, sortMode),
		[deferredQueueBeforeSearch, debouncedSearchQuery, sortMode]
	);

	// Reset during render, not in an effect, so a new search never paints a
	// frame with the previous page count. Keyed to the inputs rather than to
	// `queue`, which also changes when a film is marked watched or backfilled,
	// and the grid mustn't collapse under the visitor then.
	const [visibleCount, setVisibleCount] = useState(RESULTS_PAGE_SIZE);
	const [pagedFor, setPagedFor] = useState({ filters: deferredFilters, search: debouncedSearchQuery, sortMode });
	if (pagedFor.filters !== deferredFilters || pagedFor.search !== debouncedSearchQuery || pagedFor.sortMode !== sortMode) {
		setPagedFor({ filters: deferredFilters, search: debouncedSearchQuery, sortMode });
		setVisibleCount(RESULTS_PAGE_SIZE);
	}
	const visibleQueue = useMemo(() => queue.slice(0, visibleCount), [queue, visibleCount]);

	const unscored = useMemo(
		() => deriveSearchedSortedQueue(deferredUnscoredQueue, debouncedSearchQuery, sortMode),
		[deferredUnscoredQueue, debouncedSearchQuery, sortMode]
	);
	// Without a mood pick, unscored films are already among the results.
	const hasUnscored = isMoodFilterActive(deferredFilters.mood) && unscored.length > 0;

	return (
		<section className={styles.section}>
			<WatchlistSearchSortBar
				searchQuery={searchQuery}
				onSearchChange={setSearchQuery}
				queueBeforeSearchCount={queueBeforeSearch.length}
				matchCount={queue.length}
				totalCount={watchlist.length}
				sortMode={sortMode}
				onSortChange={setChosenSort}
				sortOptions={canRankByMatch ? QUEUE_SORT_OPTIONS : QUEUE_SORT_OPTIONS_WITHOUT_BEST}
			/>
			<StaleContent isStale={isStale}>
				{queue.length === 0 ? (
					<p className={styles.empty}>No films match. Try a different search or filter.</p>
				) : (
					<WatchlistGrid
						entries={visibleQueue}
						filters={deferredFilters}
						onStatusChange={onStatusChange}
					/>
				)}
				{queue.length > visibleCount && (
					<LoadMoreFooter
						summary={`Showing ${visibleCount} of ${queue.length}`}
						actionLabel="Show all"
						// Infinity rather than queue.length, so films that join the queue
						// afterwards show too instead of bringing the button back.
						onAction={() => setVisibleCount(Infinity)}
					/>
				)}
				{hasUnscored && (
					<UnscoredFilmsGroup
						entries={unscored}
						filters={deferredFilters}
						onStatusChange={onStatusChange}
					/>
				)}
			</StaleContent>
		</section>
	);
});
