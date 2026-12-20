'use client';

import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { localDayKey } from '@/lib/daily-order';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useHistoryEntryState } from '@/lib/hooks/useHistoryEntryState';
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

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isChosenSort = (value: unknown): value is QueueSortMode | null =>
	value === null || QUEUE_SORT_OPTIONS.some(option => option.id === value);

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
	// For a list that isn't the visitor's own: their status for each film,
	// absent when it isn't on their watchlist.
	statusByFilmId?: ReadonlyMap<number, WatchStatus>;
	// The sort used until the visitor picks one, while no filter can rank.
	unrankedSort?: 'added' | 'shuffled';
	// Mixed into the day's shuffle, so different lists don't shuffle alike.
	shuffleKey?: string;
};

// Memoised so a re-render of the page that doesn't change these props skips
// the whole grid.
export default memo(function WatchlistResultsSection({
	watchlist,
	filters,
	queueBeforeSearch,
	unscoredQueue,
	onStatusChange,
	statusByFilmId,
	unrankedSort = 'added',
	shuffleKey,
}: WatchlistResultsSectionProps) {
	// Both are kept on the history entry because coming back from a film has to
	// render the same list in the same order, or the scroll position the browser
	// restores is out of reach or lands on different films.
	const [isShowingAll, setIsShowingAll] = useHistoryEntryState('cineflux:results-show-all', false, isBoolean);
	// null until the visitor picks one.
	const [chosenSort, setChosenSort] = useHistoryEntryState<QueueSortMode | null>('cineflux:results-sort', null, isChosenSort);
	const [searchQuery, setSearchQuery] = useState('');
	// The input itself stays bound to the raw, instant value so typing never
	// feels laggy — only the actual filtering below reacts to the debounced
	// value.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
	// Fixed for the visit, so the shuffle doesn't change under the visitor at
	// midnight.
	const [day] = useState(() => localDayKey(new Date()));
	const shuffleSeed = shuffleKey ? `${shuffleKey}:${day}` : day;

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

	// Setting a ranking filter on an unfiltered list switches to best match,
	// even over a sort the visitor picked. Only a change counts: a page that
	// mounts already filtered, as on coming back from a film, keeps its sort.
	const isRankingFilterSet = isMatchRankingActive(filters);
	const wasRankingFilterSet = useRef(isRankingFilterSet);
	useEffect(() => {
		if (isRankingFilterSet && !wasRankingFilterSet.current) setChosenSort(null);
		wasRankingFilterSet.current = isRankingFilterSet;
	}, [isRankingFilterSet, setChosenSort]);

	// Best match is the default and is only offered while a filter can rank, so
	// without one the grid falls back to the unranked sort.
	const canRankByMatch = isMatchRankingActive(deferredFilters);
	const wantedSort = chosenSort ?? 'best';
	const sortMode: QueueSortMode = wantedSort === 'best' && !canRankByMatch ? unrankedSort : wantedSort;

	const queue = useMemo(
		() => deriveSearchedSortedQueue(deferredQueueBeforeSearch, debouncedSearchQuery, sortMode, shuffleSeed),
		[deferredQueueBeforeSearch, debouncedSearchQuery, sortMode, shuffleSeed]
	);

	const visibleCount = isShowingAll ? queue.length : RESULTS_PAGE_SIZE;
	const visibleQueue = useMemo(() => queue.slice(0, visibleCount), [queue, visibleCount]);

	const unscored = useMemo(
		() => deriveSearchedSortedQueue(deferredUnscoredQueue, debouncedSearchQuery, sortMode, shuffleSeed),
		[deferredUnscoredQueue, debouncedSearchQuery, sortMode, shuffleSeed]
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
						statusByFilmId={statusByFilmId}
					/>
				)}
				{queue.length > visibleCount && (
					<LoadMoreFooter
						summary={`Showing ${visibleCount} of ${queue.length}`}
						actionLabel="Show all"
						onAction={() => setIsShowingAll(true)}
					/>
				)}
				{hasUnscored && (
					<UnscoredFilmsGroup
						entries={unscored}
						filters={deferredFilters}
						onStatusChange={onStatusChange}
						statusByFilmId={statusByFilmId}
					/>
				)}
			</StaleContent>
		</section>
	);
});
