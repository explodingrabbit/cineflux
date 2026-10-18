import {
	compareByQueueSort,
	EMPTY_PROVIDER_FILTER,
	genreMatchCount,
	isGenreFilterActive,
	isMoodFilterActive,
	isProviderFilterActive,
	matchesGenreFilter,
	matchesMoodFilter,
	matchesProviderFilter,
	matchesSearchQuery,
	moodMatchStrength,
	type GenreFilter,
	type MoodFilter,
	type ProviderFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from './index';

export type FilteredWatchlistQueue = {
	// Every entry passing the filters, watched or not.
	matchCount: number;
	// The queued entries passing the filters, before the search box narrows
	// them further.
	queueBeforeSearch: WatchlistEntry[];
};

// Whether an entry belongs in the queue: unwatched, or marked watched but
// still held there by the caller.
export const isQueued = (entry: WatchlistEntry, heldIds: Set<number>): boolean =>
	!entry.watchedAt || heldIds.has(entry.filmId);

const NO_HELD_IDS: Set<number> = new Set();

export const countQueued = (watchlist: WatchlistEntry[], heldIds: Set<number> = NO_HELD_IDS): number =>
	watchlist.filter(entry => isQueued(entry, heldIds)).length;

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
	moodFilter: MoodFilter,
	genreFilter: GenreFilter,
	pendingWatchedIds: Set<number>,
	providerFilter: ProviderFilter = EMPTY_PROVIDER_FILTER
): FilteredWatchlistQueue => {
	const filtered = watchlist.filter(
		entry => matchesMoodFilter(entry, moodFilter)
			&& matchesGenreFilter(entry, genreFilter)
			&& matchesProviderFilter(entry, providerFilter)
	);
	const matchCount = filtered.length;

	// While filtering, the strongest matches lead. Mood strength ranks first
	// and genre-match count breaks ties; with no mood picked, mood strength is
	// 0 for everything, so genre-match count alone decides. Provider is
	// pass/fail with no strength, so it never ranks.
	const isAnyFilterActive = isMoodFilterActive(moodFilter) || isGenreFilterActive(genreFilter) || isProviderFilterActive(providerFilter);
	const orderedFiltered = isAnyFilterActive
		? [...filtered].sort((a, b) => {
				const moodDiff = moodMatchStrength(b, moodFilter) - moodMatchStrength(a, moodFilter);
				return moodDiff !== 0 ? moodDiff : genreMatchCount(b, genreFilter) - genreMatchCount(a, genreFilter);
			})
		: filtered;

	const queueBeforeSearch = orderedFiltered.filter(entry => isQueued(entry, pendingWatchedIds));

	return { matchCount, queueBeforeSearch };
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
