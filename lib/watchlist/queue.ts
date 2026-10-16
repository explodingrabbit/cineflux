import {
	compareByFilterRank,
	compareByQueueSort,
	EMPTY_MOOD_FILTER,
	isAnyFilterActive,
	matchesFilters,
	matchesSearchQuery,
	moodPoleCounts,
	type MoodPoleCounts,
	type QueueSortMode,
	type WatchlistEntry,
	type WatchlistFilters,
} from './index';

export type FilteredWatchlistQueue = {
	// Every entry passing the filters, watched or not.
	matchCount: number;
	// The queued entries passing the filters, before the search box narrows
	// them further.
	queueBeforeSearch: WatchlistEntry[];
	// Over the queue as the genre/provider filters narrow it, ignoring mood,
	// so each count is what picking that pole would add to the results.
	moodCounts: MoodPoleCounts;
	// Queued entries passing the genre/provider filters but with no tone
	// score yet, which no mood pick can match.
	unscoredQueue: WatchlistEntry[];
};

export const isQueued = (entry: WatchlistEntry, justWatchedIds: Set<number>): boolean =>
	!entry.watchedAt || justWatchedIds.has(entry.filmId);

const NO_JUST_WATCHED_IDS: Set<number> = new Set();

export const countQueued = (watchlist: WatchlistEntry[], justWatchedIds: Set<number> = NO_JUST_WATCHED_IDS): number =>
	watchlist.filter(entry => isQueued(entry, justWatchedIds)).length;

// Up to this many unwatched films, the landing page drops its filters for a
// plain grid plus suggestions. The filters only ever narrow the unwatched
// films, so a long list that's mostly watched has as little to filter as a
// short one. The mode holds for the rest of a visit, so marking films
// watched (or adding suggestions) can't flip it mid-visit. A guess.
export const FEW_UNWATCHED_MAX = 5;

export const hasFewUnwatched = (watchlist: WatchlistEntry[]): boolean =>
	watchlist.length > 0 && countQueued(watchlist) <= FEW_UNWATCHED_MAX;

export const deriveFilteredWatchlistQueue = (
	watchlist: WatchlistEntry[],
	filters: WatchlistFilters,
	justWatchedIds: Set<number>
): FilteredWatchlistQueue => {
	const queuedBeforeMood = watchlist.filter(
		entry => isQueued(entry, justWatchedIds) && matchesFilters(entry, { ...filters, mood: EMPTY_MOOD_FILTER })
	);
	const moodCounts = moodPoleCounts(queuedBeforeMood);
	const unscoredQueue = queuedBeforeMood.filter(entry => !entry.tone);

	const filtered = watchlist.filter(entry => matchesFilters(entry, filters));
	const matchCount = filtered.length;

	let orderedFiltered = filtered;
	if (isAnyFilterActive(filters)) {
		orderedFiltered = [...filtered].sort(compareByFilterRank(filters));
	}

	const queueBeforeSearch = orderedFiltered.filter(entry => isQueued(entry, justWatchedIds));

	return { matchCount, queueBeforeSearch, moodCounts, unscoredQueue };
};

// Narrows the filtered queue by the search box and applies the sort. Takes
// an already-filtered queue, so a search or sort change doesn't re-run the
// filters. "Best match" keeps the filtered queue's own match-strength order.
export const deriveSearchedSortedQueue = (
	queueBeforeSearch: WatchlistEntry[],
	searchQuery: string,
	sortMode: QueueSortMode
): WatchlistEntry[] => {
	const searchedQueue = queueBeforeSearch.filter(entry => matchesSearchQuery(entry, searchQuery));
	return sortMode === 'best' ? searchedQueue : [...searchedQueue].sort(compareByQueueSort(sortMode));
};
