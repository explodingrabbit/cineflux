'use client';

import { useEffect, useMemo, useState } from 'react';
import { useGridWatchStatus } from '@/lib/hooks/useGridWatchStatus';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import { useWatchlistFilterState } from '@/lib/hooks/useWatchlistFilterState';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import type { RecommendedFilm } from '@/lib/suggestions/types';
import {
	compareByQueueSort,
	EMPTY_MOOD_FILTER,
	EMPTY_PROVIDER_FILTER,
	genreCountsForWatchlist,
	providerCountsForWatchlist,
	watchlistEntryFromSuggestion,
	type GenreFilter,
	type WatchStatus,
} from '@/lib/watchlist';
import { deriveFilteredWatchlistQueue, isQueued } from '@/lib/watchlist/queue';
import { useSyncedWatchlist, useWatchlistProviderRefresh } from '@/lib/watchlist/sync';
import PageHeading from './PageHeading';
import WatchlistFilterBar from './WatchlistFilterBar';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistGrid from './WatchlistGrid';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';
import WatchlistSuggestions from './WatchlistSuggestions';

const EMPTY_GENRE_FILTER: GenreFilter = [];

// 'few': too few unwatched films to be worth filtering (see hasFewUnwatched)
// — a plain grid plus a Suggested row instead. 'many': the filters, search and sort.
export type WatchlistHomeMode = 'few' | 'many';

// The landing page for a returning visitor — someone who's already saved
// something to their watchlist. Rendered at '/' by app/page.tsx's
// dispatcher, which only mounts this once watchlist.length > 0 and picks
// the mode once per visit, so this component doesn't need its own
// empty-watchlist guard or threshold.
export default function WatchlistHome({ mode }: { mode: WatchlistHomeMode }) {
	const isFew = mode === 'few';
	const { watchlist, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const {
		moodFilter: storedMoodFilter,
		setMoodFilter,
		genreFilter: storedGenreFilter,
		setGenreFilter,
		providerFilter: storedProviderFilter,
		setProviderFilter,
		hasActiveFilters,
		clearAll: handleClearAllFilters,
	} = useWatchlistFilterState();
	// Few mode deliberately neither applies nor clears the stored filters: if
	// the list grows into many mode, the visitor's last filters are still there.
	const moodFilter = isFew ? EMPTY_MOOD_FILTER : storedMoodFilter;
	const genreFilter = isFew ? EMPTY_GENRE_FILTER : storedGenreFilter;
	const providerFilter = isFew ? EMPTY_PROVIDER_FILTER : storedProviderFilter;

	const [isFiltersOpen, setIsFiltersOpen] = useState(false);
	// Sticky once true, same reasoning as WatchlistPanel's own `hasOpened` —
	// the background provider refresh (and the region lookup it needs) only
	// starts once this dialog has actually been opened, so a visitor who
	// never touches it is never prompted for location on every page load.
	const [hasOpenedFilters, setHasOpenedFilters] = useState(false);
	// Locks background scroll while the dialog's open, same as every other
	// header-anchored modal in the app (see FilmHeaderBar). captureScrollPosition
	// must run synchronously in the click handler that opens it, before
	// showModal() — see useScrollLock's own doc comment for why.
	const captureScrollPosition = useScrollLock(isFiltersOpen);
	const { region } = useUserRegion(hasOpenedFilters);
	useWatchlistProviderRefresh(hasOpenedFilters, region);

	const genreCounts = useMemo(() => genreCountsForWatchlist(watchlist), [watchlist]);
	const providerCounts = useMemo(() => providerCountsForWatchlist(watchlist), [watchlist]);

	// A film the grid just marked watched stays in queueBeforeSearch below
	// despite now being watched (see useGridWatchStatus), until the
	// mood/genre/provider filters themselves change — never, in few mode.
	const { pendingWatchedIds, visitWatchedIds, changeStatus, changeEntryStatus, resetPending } = useGridWatchStatus(setWatchStatus);
	useEffect(() => {
		resetPending();
	}, [moodFilter, genreFilter, providerFilter, resetPending]);

	// Counts a film the grid marked watched for the rest of the visit, even
	// once a filter change has let it leave the grid.
	const unwatchedCount = watchlist.filter(entry => isQueued(entry, visitWatchedIds)).length;

	// matchCount is only for the filters dialog's own "N of M films match"
	// footer (every entry matching the current filters, watched or not).
	// queueBeforeSearch is the heading subtitle's own count below: just the
	// unwatched (or pending-watched, see above) entries matching those same
	// filters, ignoring the results grid's own (separately debounced) search
	// text — passed down to WatchlistResultsSection so it isn't recomputed a
	// second time there.
	const { matchCount, queueBeforeSearch } = useMemo(
		() => deriveFilteredWatchlistQueue(watchlist, moodFilter, genreFilter, pendingWatchedIds, providerFilter),
		[watchlist, moodFilter, genreFilter, pendingWatchedIds, providerFilter]
	);
	const filteredUnwatchedCount = queueBeforeSearch.length;
	const fewQueue = useMemo(
		() => (isFew ? [...queueBeforeSearch].sort(compareByQueueSort('added')) : []),
		[isFew, queueBeforeSearch]
	);

	// Films added from the Suggested row on this visit. They join the grid
	// straight away, but stay out of the seeds — so an added suggestion
	// keeps its slot in the row (rather than vanishing from it, as a film now
	// on the watchlist) and the row doesn't refetch or reshuffle around it
	// as a new seed.
	const [addedFromSuggestions, setAddedFromSuggestions] = useState<ReadonlySet<number>>(new Set());
	const seedSource = useMemo(() => {
		if (addedFromSuggestions.size === 0) return watchlist;
		const listedBefore = watchlist.filter(entry => !addedFromSuggestions.has(entry.filmId));
		// Only films added here are left: seed from those rather than show
		// no suggestions at all.
		return listedBefore.length > 0 ? listedBefore : watchlist;
	}, [watchlist, addedFromSuggestions]);
	const { seeds, suggestions, isLoading: isLoadingSuggestions } = useWatchlistSuggestions(seedSource, isFew);

	const handleSuggestionStatusChange = (film: RecommendedFilm, next: WatchStatus | undefined) => {
		setAddedFromSuggestions(prev => {
			if ((next !== undefined) === prev.has(film.id)) return prev;
			const updated = new Set(prev);
			if (next === undefined) updated.delete(film.id);
			else updated.add(film.id);
			return updated;
		});
		changeStatus(film.id, next, () => watchlistEntryFromSuggestion(film));
	};

	const openFilters = () => {
		captureScrollPosition();
		setHasOpenedFilters(true);
		setIsFiltersOpen(true);
	};

	// Scrolls back to the heading whenever a filter changes, so picking one
	// further down the page (e.g. from the fixed mobile bar's dialog) doesn't
	// leave the results grid's new (shorter) content scrolled past. Skipped
	// on back/forward navigation to this page (see usePopstateAwareScrollReset),
	// so returning here doesn't fight the browser's own scroll-position
	// restoration.
	//
	// skip=isFiltersOpen: mood/genre/provider changes made inside the filters
	// dialog land here too (it's the same state), but scrolling while it's
	// open is both invisible (useScrollLock has the background pinned via
	// position: fixed) and pointless — useScrollLock's own cleanup restores
	// the pre-open scroll position the instant it closes, which would just
	// undo this anyway. Waiting for isFiltersOpen to flip back to false
	// instead means this runs (and wins — useScrollLock's hook is called
	// earlier in this component, so its effects run first) right after that
	// restore.
	//
	// Skipped entirely in few mode, which has no filters: its only run would
	// be on mount, which a back navigation here would scroll to the top —
	// this hook only starts listening for popstate once mounted.
	usePopstateAwareScrollReset([moodFilter, genreFilter, providerFilter, isFiltersOpen], isFew || isFiltersOpen);

	const unwatchedFilms = `unwatched film${unwatchedCount === 1 ? '' : 's'}`;
	const subtitle = isFew
		? (unwatchedCount === 0 ? 'Nothing unwatched on your list yet' : `${unwatchedCount} ${unwatchedFilms}`)
		: `${filteredUnwatchedCount} of ${unwatchedCount} ${unwatchedFilms}`;

	return (
		<>
			<PageHeading title="What to watch?" subtitle={subtitle} />
			{isFew ? (
				<>
					{fewQueue.length > 0 && <WatchlistGrid entries={fewQueue} onStatusChange={changeEntryStatus} />}
					<WatchlistSuggestions
						seeds={seeds}
						suggestions={suggestions}
						isLoading={isLoadingSuggestions}
						watchStatus={watchStatus}
						onStatusChange={handleSuggestionStatusChange}
					/>
				</>
			) : (
				<>
					<WatchlistFilterBar
						moodFilter={moodFilter}
						onMoodChange={setMoodFilter}
						genreFilter={genreFilter}
						onGenreChange={setGenreFilter}
						providerFilter={providerFilter}
						onProviderChange={setProviderFilter}
						providerCounts={providerCounts}
						hasActiveFilters={hasActiveFilters}
						onClearAll={handleClearAllFilters}
						onOpenFilters={openFilters}
					/>
					<WatchlistResultsSection
						watchlist={watchlist}
						moodFilter={moodFilter}
						genreFilter={genreFilter}
						queueBeforeSearch={queueBeforeSearch}
						onStatusChange={changeEntryStatus}
					/>
					<WatchlistMobileFilterBar moodFilter={moodFilter} onOpenFilters={openFilters} />
					<WatchlistFiltersDialog
						isOpen={isFiltersOpen}
						onClose={() => setIsFiltersOpen(false)}
						moodFilter={moodFilter}
						onMoodChange={setMoodFilter}
						genreFilter={genreFilter}
						onGenreChange={setGenreFilter}
						genreCounts={genreCounts}
						providerFilter={providerFilter}
						onProviderChange={setProviderFilter}
						providerCounts={providerCounts}
						matchCount={matchCount}
						totalCount={watchlist.length}
					/>
				</>
			)}
		</>
	);
}
