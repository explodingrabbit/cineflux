'use client';

import { useMemo, useRef, useState } from 'react';
import type { FiltersDialogStart, WatchlistEntry } from '@/lib/watchlist';
import { deriveFilteredWatchlistQueue, deriveFilterOptionCounts } from '@/lib/watchlist/queue';
import { useIsMobile } from './useMediaQuery';
import { usePopstateAwareScrollReset } from './usePopstateAwareScrollReset';
import { useScrollLock } from './useScrollLock';
import { useWatchlistFilterState } from './useWatchlistFilterState';

// A watchlist's filters, the filters dialog, and what they leave of the list:
// everything a page showing the filter bar, the filtered results and the
// filters dialog needs to wire them together.
export function useWatchlistFilterView(watchlist: WatchlistEntry[], justWatchedIds: Set<number>) {
	const { filters, setFilters } = useWatchlistFilterState();

	const [isFiltersOpen, setIsFiltersOpen] = useState(false);
	const [filtersStartAt, setFiltersStartAt] = useState<FiltersDialogStart>('top');
	// Sticky once true: the provider lookup (and the region lookup it needs)
	// only starts once this dialog has actually been opened, so a visitor who
	// never touches it is never prompted for location on every page load.
	const [hasOpenedFilters, setHasOpenedFilters] = useState(false);
	// captureScrollPosition must run synchronously in the click handler that
	// opens the dialog, before showModal().
	const captureScrollPosition = useScrollLock(isFiltersOpen);

	const optionCounts = useMemo(
		() => deriveFilterOptionCounts(watchlist, justWatchedIds),
		[watchlist, justWatchedIds]
	);

	// queueBeforeSearch is the count in both the heading subtitle and the
	// filters dialog's footer: the unwatched (or just-watched) entries
	// matching the filters, ignoring the results grid's own (separately
	// debounced) search text. It's passed down to the results section so it
	// isn't recomputed a second time there.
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

	const openFilters = (startAt: FiltersDialogStart = 'top') => {
		captureScrollPosition();
		setFiltersStartAt(startAt);
		setHasOpenedFilters(true);
		setIsFiltersOpen(true);
	};

	const closeFilters = () => setIsFiltersOpen(false);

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
	// earlier in this hook, so its effects run first) right after that
	// restore.
	usePopstateAwareScrollReset([filters, isFiltersOpen], isFiltersOpen);

	return {
		filters,
		setFilters,
		isFiltersOpen,
		filtersStartAt,
		hasOpenedFilters,
		openFilters,
		closeFilters,
		optionCounts,
		queueBeforeSearch,
		unscoredQueue,
		// What the results grid shows, held while the full-screen dialog is open.
		gridInputs: gridInputs.current,
	};
}
