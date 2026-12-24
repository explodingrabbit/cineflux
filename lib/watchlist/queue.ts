import { inDailyOrder } from '@/lib/daily-order';
import {
	compareByFilterRank,
	compareByQueueSort,
	EMPTY_MOOD_FILTER,
	genreCountsForWatchlist,
	isAnyFilterActive,
	matchesFilters,
	matchesSearchQuery,
	moodPoleCounts,
	providerCountsForWatchlist,
	type MoodPoleCounts,
	type ProviderCount,
	type QueueSortMode,
	type WatchlistEntry,
	type WatchlistFilters,
} from './index';

export type FilteredWatchlistQueue = {
	// The queued entries passing the filters, before the search box narrows
	// them further.
	queueBeforeSearch: WatchlistEntry[];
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
// plain grid. The filters only ever narrow the unwatched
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
	const byNewest = compareByQueueSort('added');
	// No score to rank by, so "Best match" lists these newest first.
	const unscoredQueue = queuedBeforeMood.filter(entry => !entry.tone).sort(byNewest);

	let queueBeforeSearch = watchlist.filter(entry => isQueued(entry, justWatchedIds) && matchesFilters(entry, filters));
	if (isAnyFilterActive(filters)) {
		const byRank = compareByFilterRank(filters);
		// Equal matches newest first, as with no filter at all: the watchlist
		// itself is stored oldest first.
		queueBeforeSearch = queueBeforeSearch.sort((a, b) => byRank(a, b) || byNewest(a, b));
	}

	return { queueBeforeSearch, unscoredQueue };
};

export type FilterOptionCounts = {
	mood: MoodPoleCounts;
	genre: Array<{ name: string; count: number }>;
	provider: ProviderCount[];
};

// How many queued films each filter option covers, whatever else is
// filtered. Every genre and provider on the watchlist stays listed, at 0 if
// need be, so a pick whose films are all watched can still be unpicked.
export const deriveFilterOptionCounts = (watchlist: WatchlistEntry[], justWatchedIds: Set<number>): FilterOptionCounts => {
	const queued = watchlist.filter(entry => isQueued(entry, justWatchedIds));
	return {
		mood: moodPoleCounts(queued),
		genre: genreCountsForWatchlist(watchlist, queued),
		provider: providerCountsForWatchlist(watchlist, queued),
	};
};

const filmKey = (entry: WatchlistEntry): string => String(entry.filmId);

// Narrows the filtered queue by the search box and applies the sort. Takes
// an already-filtered queue, so a search or sort change doesn't re-run the
// filters. "Best match" keeps the filtered queue's own match-strength order.
// `shuffleSeed` only matters to "Shuffled": the same seed always gives the
// same order, so it should change no more than daily.
export const deriveSearchedSortedQueue = (
	queueBeforeSearch: WatchlistEntry[],
	searchQuery: string,
	sortMode: QueueSortMode,
	shuffleSeed = ''
): WatchlistEntry[] => {
	const searchedQueue = queueBeforeSearch.filter(entry => matchesSearchQuery(entry, searchQuery));
	if (sortMode === 'best') return searchedQueue;
	if (sortMode === 'shuffled') return inDailyOrder(searchedQueue, shuffleSeed, filmKey);
	return [...searchedQueue].sort(compareByQueueSort(sortMode));
};

export type UpvotedGroups = { upvoted: WatchlistEntry[]; rest: WatchlistEntry[] };

// Splits an already searched and sorted queue into its upvoted films, most
// upvotes first, and the rest. Ties, and the rest, keep the queue's own
// order, so grouping works on top of every sort.
export const groupByUpvotes = (
	queue: WatchlistEntry[],
	upvotes: Readonly<Record<number, { count: number }>>
): UpvotedGroups => {
	const countOf = (entry: WatchlistEntry) => upvotes[entry.filmId]?.count ?? 0;
	const upvoted = queue.filter(entry => countOf(entry) > 0).sort((a, b) => countOf(b) - countOf(a));
	const rest = queue.filter(entry => countOf(entry) === 0);
	return { upvoted, rest };
};
