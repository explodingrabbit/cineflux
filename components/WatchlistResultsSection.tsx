'use client';

import { memo, useDeferredValue, useId, useMemo, useState, type ReactNode } from 'react';
import { ArrowFatUpIcon } from '@phosphor-icons/react';
import { localDayKey } from '@/lib/daily-order';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useHistoryEntryState } from '@/lib/hooks/useHistoryEntryState';
import type { UpvotesState } from '@/lib/hooks/useUpvotes';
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
import { deriveSearchedSortedQueue, groupByUpvotes } from '@/lib/watchlist/queue';
import CountedHeading from './CountedHeading';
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
const isChosenUnrankedSort = (value: unknown): value is QueueSortMode | null =>
	value !== 'best' && isChosenSort(value);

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
	// Given, cards show upvotes and the grid can be grouped by them.
	upvotes?: UpvotesState;
	// Whether "Group by upvoted" starts on, until the visitor flips it.
	groupByUpvotesByDefault?: boolean;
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
	upvotes,
	groupByUpvotesByDefault = false,
}: WatchlistResultsSectionProps) {
	// Both are kept on the history entry because coming back from a film has to
	// render the same list in the same order, or the scroll position the browser
	// restores is out of reach or lands on different films.
	const [isShowingAll, setIsShowingAll] = useHistoryEntryState('cineflux:results-show-all', false, isBoolean);
	// One sort remembered for while a filter can rank and one for while none
	// can, each null until the visitor picks one there, so setting or
	// clearing filters brings back whatever was last picked for that state.
	const [chosenUnrankedSort, setChosenUnrankedSort] = useHistoryEntryState<QueueSortMode | null>('cineflux:results-sort', null, isChosenUnrankedSort);
	const [chosenRankedSort, setChosenRankedSort] = useHistoryEntryState<QueueSortMode | null>('cineflux:results-sort-ranked', null, isChosenSort);
	const [isGroupingChosen, setIsGroupingChosen] = useHistoryEntryState('cineflux:results-group-by-upvotes', groupByUpvotesByDefault, isBoolean);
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

	const canRankByMatch = isMatchRankingActive(deferredFilters);
	const sortMode: QueueSortMode = canRankByMatch
		? chosenRankedSort ?? 'best'
		: chosenUnrankedSort ?? unrankedSort;
	const setChosenSort = canRankByMatch ? setChosenRankedSort : setChosenUnrankedSort;

	const queue = useMemo(
		() => deriveSearchedSortedQueue(deferredQueueBeforeSearch, debouncedSearchQuery, sortMode, shuffleSeed),
		[deferredQueueBeforeSearch, debouncedSearchQuery, sortMode, shuffleSeed]
	);

	const liveUpvotes = upvotes?.upvotes;
	const loadedUpvotes = upvotes?.loadedUpvotes;
	const isGrouped = !!upvotes && isGroupingChosen;
	const hasUpvotedFilm = useMemo(
		() => !!liveUpvotes && watchlist.some(entry => !entry.watchedAt && liveUpvotes[entry.filmId]),
		[watchlist, liveUpvotes]
	);

	// Grouped by the counts as they were when the visitor last changed what's
	// shown (or the upvotes last loaded), not as they are: a film that gains
	// or loses an upvote here keeps its place, rather than jumping away from
	// under the pointer, until then.
	const [heldGrouping, setHeldGrouping] = useState({ queue, loadedUpvotes, isGrouped, counts: liveUpvotes });
	let groupingCounts = heldGrouping.counts;
	if (heldGrouping.queue !== queue || heldGrouping.loadedUpvotes !== loadedUpvotes || heldGrouping.isGrouped !== isGrouped) {
		setHeldGrouping({ queue, loadedUpvotes, isGrouped, counts: liveUpvotes });
		groupingCounts = liveUpvotes;
	}
	const groups = useMemo(
		() => (isGrouped && groupingCounts ? groupByUpvotes(queue, groupingCounts) : null),
		[isGrouped, groupingCounts, queue]
	);
	const orderedQueue = useMemo(() => (groups ? [...groups.upvoted, ...groups.rest] : queue), [groups, queue]);

	const visibleCount = isShowingAll ? orderedQueue.length : RESULTS_PAGE_SIZE;
	const visibleQueue = useMemo(() => orderedQueue.slice(0, visibleCount), [orderedQueue, visibleCount]);
	const upvotedHeadingId = useId();
	const restHeadingId = useId();

	const unscored = useMemo(
		() => deriveSearchedSortedQueue(deferredUnscoredQueue, debouncedSearchQuery, sortMode, shuffleSeed),
		[deferredUnscoredQueue, debouncedSearchQuery, sortMode, shuffleSeed]
	);
	// Without a mood pick, unscored films are already among the results.
	const hasUnscored = isMoodFilterActive(deferredFilters.mood) && unscored.length > 0;

	let results: ReactNode;
	if (queue.length === 0) {
		results = <p className={styles.empty}>No films match. Try a different search or filter.</p>;
	} else if (groups && groups.upvoted.length > 0 && groups.rest.length > 0) {
		const visibleUpvoted = visibleQueue.slice(0, groups.upvoted.length);
		const visibleRest = visibleQueue.slice(groups.upvoted.length);
		results = (
			<>
				<section className={styles.group} aria-labelledby={upvotedHeadingId}>
					<CountedHeading
						id={upvotedHeadingId}
						icon={<ArrowFatUpIcon weight="fill" aria-hidden="true" />}
						label="Upvoted"
						count={groups.upvoted.length}
					/>
					<WatchlistGrid
						entries={visibleUpvoted}
						filters={deferredFilters}
						onStatusChange={onStatusChange}
						statusByFilmId={statusByFilmId}
						upvotes={upvotes}
					/>
				</section>
				{visibleRest.length > 0 && (
					<section className={styles.group} aria-labelledby={restHeadingId}>
						<CountedHeading id={restHeadingId} label="No upvotes yet" count={groups.rest.length} />
						<WatchlistGrid
							entries={visibleRest}
							filters={deferredFilters}
							onStatusChange={onStatusChange}
							statusByFilmId={statusByFilmId}
							upvotes={upvotes}
						/>
					</section>
				)}
			</>
		);
	} else {
		results = (
			<WatchlistGrid
				entries={visibleQueue}
				filters={deferredFilters}
				onStatusChange={onStatusChange}
				statusByFilmId={statusByFilmId}
				upvotes={upvotes}
			/>
		);
	}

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
				isGroupedByUpvotes={isGroupingChosen}
				onGroupByUpvotesChange={hasUpvotedFilm ? setIsGroupingChosen : undefined}
			/>
			<StaleContent isStale={isStale}>
				{results}
				{orderedQueue.length > visibleCount && (
					<LoadMoreFooter
						summary={`Showing ${visibleCount} of ${orderedQueue.length}`}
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
						upvotes={upvotes}
					/>
				)}
			</StaleContent>
		</section>
	);
});
