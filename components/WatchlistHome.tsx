'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useGridWatchStatus } from '@/lib/hooks/useGridWatchStatus';
import { useIsMobile } from '@/lib/hooks/useMediaQuery';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import { useWatchlistFilterState } from '@/lib/hooks/useWatchlistFilterState';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import {
	compareByQueueSort,
	EMPTY_GENRE_FILTER,
	EMPTY_MOOD_FILTER,
	EMPTY_PROVIDER_FILTER,
	genreCountsForWatchlist,
	providerCountsForWatchlist,
} from '@/lib/watchlist';
import { countQueued, deriveFilteredWatchlistQueue, isQueued } from '@/lib/watchlist/queue';
import { useSyncedWatchlist, useWatchlistProviderRefresh } from '@/lib/watchlist/sync';
import PageHeading from './PageHeading';
import WatchlistFilterBar from './WatchlistFilterBar';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistGrid from './WatchlistGrid';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';
import WatchlistSuggestions from './WatchlistSuggestions';

// 'few': too few unwatched films to be worth filtering — a plain grid plus a
// Suggested row instead. 'many': the filters, search and sort.
export type WatchlistHomeMode = 'few' | 'many';

// The landing page for a returning visitor — someone who's already saved
// something to their watchlist. Only mounted once the list is non-empty,
// with the mode picked by the caller, so this needs no empty-watchlist guard
// or threshold of its own.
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
	// Sticky once true: the background provider refresh (and the region
	// lookup it needs) only starts once this dialog has actually been opened,
	// so a visitor who never touches it is never prompted for location on
	// every page load.
	const [hasOpenedFilters, setHasOpenedFilters] = useState(false);
	// captureScrollPosition must run synchronously in the click handler that
	// opens the dialog, before showModal().
	const captureScrollPosition = useScrollLock(isFiltersOpen);
	const { region } = useUserRegion(hasOpenedFilters);
	useWatchlistProviderRefresh(hasOpenedFilters, region);

	// Only the filters need these, so few mode skips them.
	const genreCounts = useMemo(() => (isFew ? [] : genreCountsForWatchlist(watchlist)), [isFew, watchlist]);
	const providerCounts = useMemo(() => (isFew ? [] : providerCountsForWatchlist(watchlist)), [isFew, watchlist]);

	// A film the grid just marked watched stays in queueBeforeSearch below
	// despite now being watched, until the mood/genre/provider filters
	// themselves change — never, in few mode.
	const { pendingWatchedIds, visitWatchedIds, changeStatus, changeEntryStatus, resetPending } = useGridWatchStatus(setWatchStatus);
	useEffect(() => {
		resetPending();
	}, [moodFilter, genreFilter, providerFilter, resetPending]);

	// Counts a film the grid marked watched for the rest of the visit, even
	// once a filter change has let it leave the grid.
	const unwatchedCount = countQueued(watchlist, visitWatchedIds);

	// matchCount is only for the filters dialog's own "N of M films match"
	// footer (every entry matching the current filters, watched or not).
	// queueBeforeSearch is the heading subtitle's own count below: just the
	// unwatched (or pending-watched, see above) entries matching those same
	// filters, ignoring the results grid's own (separately debounced) search
	// text — passed down to WatchlistResultsSection so it isn't recomputed a
	// second time there.
	//
	// Few mode has no filters, search or sort, so it skips the full
	// derivation for just the queue, newest first.
	const { matchCount, queueBeforeSearch } = useMemo(
		() => isFew
			? {
				matchCount: watchlist.length,
				queueBeforeSearch: watchlist.filter(entry => isQueued(entry, pendingWatchedIds)).sort(compareByQueueSort('added')),
			}
			: deriveFilteredWatchlistQueue(watchlist, moodFilter, genreFilter, pendingWatchedIds, providerFilter),
		[isFew, watchlist, moodFilter, genreFilter, pendingWatchedIds, providerFilter]
	);
	const filteredUnwatchedCount = queueBeforeSearch.length;

	// On a phone the filters dialog covers the whole screen, so the grid keeps
	// its last inputs until it closes rather than re-rendering, unseen, on
	// every toggle: rendering a large grid behind the dialog made the toggles
	// themselves hang.
	const isDialogFullScreen = useIsMobile();
	const gridInputs = useRef({ queueBeforeSearch, moodFilter, genreFilter });
	if (!(isFiltersOpen && isDialogFullScreen)) gridInputs.current = { queueBeforeSearch, moodFilter, genreFilter };

	const suggestedRow = useWatchlistSuggestions(watchlist, isFew, changeStatus);

	const openFilters = () => {
		captureScrollPosition();
		setHasOpenedFilters(true);
		setIsFiltersOpen(true);
	};

	// Scrolls back to the heading whenever a filter changes, so picking one
	// further down the page (e.g. from the fixed mobile bar's dialog) doesn't
	// leave the results grid's new (shorter) content scrolled past. Skipped
	// on back/forward navigation to this page, so returning here doesn't
	// fight the browser's own scroll-position restoration.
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
					{queueBeforeSearch.length > 0 && <WatchlistGrid entries={queueBeforeSearch} onStatusChange={changeEntryStatus} />}
					<WatchlistSuggestions {...suggestedRow} watchStatus={watchStatus} />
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
						moodFilter={gridInputs.current.moodFilter}
						genreFilter={gridInputs.current.genreFilter}
						queueBeforeSearch={gridInputs.current.queueBeforeSearch}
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
