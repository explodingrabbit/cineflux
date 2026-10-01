import {
	compareByQueueSort,
	EMPTY_PROVIDER_FILTER,
	genreMatchCount,
	isFullMoodMatch,
	isGenreFilterActive,
	isMoodFilterActive,
	isProviderFilterActive,
	matchesGenreFilter,
	matchesMoodFilter,
	matchesProviderFilter,
	matchesSearchQuery,
	moodMatchStrength,
	pickedMoodAxisCount,
	type GenreFilter,
	type MoodFilter,
	type ProviderFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from './index';

export type WatchlistQueue = {
	// How many entries pass the mood/genre filter, and how many don't —
	// shown in the filters sheet's own count and the list view's "N hidden
	// by filters" note, respectively.
	matchCount: number;
	hiddenCount: number;
	// The queue (unwatched, or watched-but-still-lingering in its post-mark
	// undo window) before the search box narrows it further — used for the
	// list view's "everything is watched" vs "nothing matches" empty states,
	// and to size the search placeholder on mobile without waiting on the
	// debounced search value.
	queueBeforeSearch: WatchlistEntry[];
	watched: WatchlistEntry[];
	// queueBeforeSearch narrowed by the search query, then sorted.
	queue: WatchlistEntry[];
	// Whether queue is currently split into queueFull/queuePartial below —
	// only meaningful once 2+ mood axes are picked (see isFullMoodMatch) and
	// only under the default "Best match" sort; any other sort abandons the
	// mood grouping for one flat queue.
	hasGroupedMoodMatches: boolean;
	queueFull: WatchlistEntry[];
	queuePartial: WatchlistEntry[];
};

// Pure derivation of everything WatchlistPanel's list view renders from the
// raw watchlist plus its current filter/search/sort state — kept separate
// from the component so it can be tested directly, the way every other
// watchlist rule in this module already is.
export const deriveWatchlistQueue = (
	watchlist: WatchlistEntry[],
	moodFilter: MoodFilter,
	genreFilter: GenreFilter,
	searchQuery: string,
	sortMode: QueueSortMode,
	pendingWatchedIds: Set<number>,
	providerFilter: ProviderFilter = EMPTY_PROVIDER_FILTER
): WatchlistQueue => {
	const filtered = watchlist.filter(
		entry => matchesMoodFilter(entry, moodFilter)
			&& matchesGenreFilter(entry, genreFilter)
			&& matchesProviderFilter(entry, providerFilter)
	);
	const matchCount = filtered.length;
	const hiddenCount = watchlist.length - matchCount;

	// While filtering, the strongest matches lead — everything already passes
	// the filter, so ranking by how strongly it leans toward the picked poles
	// is more useful here than the usual watched-recency order. Mood is the
	// primary key and genre-match-count a secondary tie-break within it; when
	// no mood axis is picked, moodMatchStrength is uniformly 0 for every
	// entry, so this collapses to ranking by genre-match-count alone.
	// Provider is a binary pass/fail with no strength of its own, so it only
	// ever contributes by being part of `filtered` above — it doesn't add a
	// third ranking key.
	const isAnyFilterActive = isMoodFilterActive(moodFilter) || isGenreFilterActive(genreFilter) || isProviderFilterActive(providerFilter);
	const orderedFiltered = isAnyFilterActive
		? [...filtered].sort((a, b) => {
				const moodDiff = moodMatchStrength(b, moodFilter) - moodMatchStrength(a, moodFilter);
				return moodDiff !== 0 ? moodDiff : genreMatchCount(b, genreFilter) - genreMatchCount(a, genreFilter);
			})
		: filtered;

	const queueBeforeSearch = orderedFiltered.filter(entry => !entry.watchedAt || pendingWatchedIds.has(entry.filmId));
	const watched = isAnyFilterActive
		? orderedFiltered.filter(entry => entry.watchedAt && !pendingWatchedIds.has(entry.filmId))
		: orderedFiltered
			.filter(entry => entry.watchedAt && !pendingWatchedIds.has(entry.filmId))
			.sort((a, b) => b.watchedAt!.localeCompare(a.watchedAt!));

	// Search and sort apply only to the queue — the Watched section above is
	// untouched by either, on purpose.
	const searchedQueue = queueBeforeSearch.filter(entry => matchesSearchQuery(entry, searchQuery));

	// Below 2 picks, "matches everything picked" and "matches something picked"
	// are the same concept, so grouping only kicks in once that distinction is
	// meaningful — and only under the default "Best match" sort: picking any
	// other sort abandons the mood grouping entirely for one flat list,
	// regardless of how many mood axes are picked. searchedQueue is already
	// sorted by moodMatchStrength when sortMode is 'best', so filtering it
	// twice keeps each group's internal order without a re-sort.
	const hasGroupedMoodMatches = sortMode === 'best' && pickedMoodAxisCount(moodFilter) >= 2;
	const queue = sortMode === 'best' ? searchedQueue : [...searchedQueue].sort(compareByQueueSort(sortMode));
	const queueFull = hasGroupedMoodMatches ? queue.filter(entry => isFullMoodMatch(entry, moodFilter)) : [];
	const queuePartial = hasGroupedMoodMatches ? queue.filter(entry => !isFullMoodMatch(entry, moodFilter)) : [];

	return { matchCount, hiddenCount, queueBeforeSearch, watched, queue, hasGroupedMoodMatches, queueFull, queuePartial };
};
