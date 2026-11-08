'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useJustWatchedFilms } from '@/lib/hooks/useJustWatchedFilms';
import { useIsMobile } from '@/lib/hooks/useMediaQuery';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import { useWatchlistFilterState } from '@/lib/hooks/useWatchlistFilterState';
import { isMoodFilterActive } from '@/lib/watchlist';
import { countQueued, deriveFilteredWatchlistQueue, deriveFilterOptionCounts } from '@/lib/watchlist/queue';
import { useWatchlistProviderRefresh } from '@/lib/watchlist/providerRefresh';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import WatchlistFilterBar from './WatchlistFilterBar';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistHomeHeading from './WatchlistHomeHeading';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';
import WatchlistSuggestions from './WatchlistSuggestions';

// The landing page for a returning visitor with enough unwatched films to
// filter: the mood bar and filters dialog, the searchable, sortable grid, then
// a Suggested row.
export default function ManyFilmsHome() {
	const { watchlist, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { filters, setFilters } = useWatchlistFilterState();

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

	const { justWatchedIds, watchedThisVisitIds, changeStatus, changeEntryStatus, releaseJustWatched } = useJustWatchedFilms(setWatchStatus);
	useEffect(() => {
		releaseJustWatched();
	}, [filters, releaseJustWatched]);

	const suggestedRow = useWatchlistSuggestions(watchlist, true, changeStatus, watchedThisVisitIds);

	// A button rather than an #suggested link: a hash link adds a history
	// entry, so Back would undo the jump instead of leaving the page.
	let jumpToSuggestions: (() => void) | undefined;
	if (suggestedRow.isLoading || suggestedRow.suggestions.length > 0) {
		jumpToSuggestions = () => {
			let behavior: ScrollBehavior = 'smooth';
			if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) behavior = 'auto';
			document.getElementById('suggested')?.scrollIntoView({ behavior });
		};
	}

	const unwatchedCount = countQueued(watchlist, watchedThisVisitIds);
	const optionCounts = useMemo(
		() => deriveFilterOptionCounts(watchlist, justWatchedIds),
		[watchlist, justWatchedIds]
	);

	// queueBeforeSearch is the count in both the heading subtitle and the
	// filters dialog's footer: the unwatched (or just-watched) entries
	// matching the filters, ignoring the results grid's own (separately
	// debounced) search text. It's passed down to WatchlistResultsSection so
	// it isn't recomputed a second time there.
	const { queueBeforeSearch, unscoredQueue } = useMemo(
		() => deriveFilteredWatchlistQueue(watchlist, filters, justWatchedIds),
		[watchlist, filters, justWatchedIds]
	);

	// On a phone the filters dialog covers the whole screen, so the grid keeps
	// its last inputs until it closes rather than re-rendering, unseen, on
	// every toggle: rendering a large grid behind the dialog made the toggles
	// themselves hang.
	const isDialogFullScreen = useIsMobile();
	const gridInputs = useRef({ queueBeforeSearch, unscoredQueue, filters });
	if (!(isFiltersOpen && isDialogFullScreen)) gridInputs.current = { queueBeforeSearch, unscoredQueue, filters };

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
	usePopstateAwareScrollReset([filters, isFiltersOpen], isFiltersOpen);

	return (
		<>
			<WatchlistHomeHeading
				unwatchedCount={unwatchedCount}
				filteredCount={queueBeforeSearch.length}
				onJumpToSuggestions={jumpToSuggestions}
			/>
			<WatchlistFilterBar
				filters={filters}
				onFiltersChange={setFilters}
				moodCounts={optionCounts.mood}
				providerCounts={optionCounts.provider}
				onOpenFilters={openFilters}
			/>
			<WatchlistResultsSection
				watchlist={watchlist}
				filters={gridInputs.current.filters}
				queueBeforeSearch={gridInputs.current.queueBeforeSearch}
				unscoredQueue={gridInputs.current.unscoredQueue}
				onStatusChange={changeEntryStatus}
			/>
			<WatchlistSuggestions {...suggestedRow} watchStatus={watchStatus} />
			<WatchlistMobileFilterBar moodFilter={filters.mood} onOpenFilters={openFilters} />
			<WatchlistFiltersDialog
				isOpen={isFiltersOpen}
				onClose={() => setIsFiltersOpen(false)}
				filters={filters}
				onFiltersChange={setFilters}
				moodCounts={optionCounts.mood}
				genreCounts={optionCounts.genre}
				providerCounts={optionCounts.provider}
				matchCount={queueBeforeSearch.length}
				totalCount={unwatchedCount}
				unscoredCount={isMoodFilterActive(filters.mood) ? unscoredQueue.length : 0}
			/>
		</>
	);
}
