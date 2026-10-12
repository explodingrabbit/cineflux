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
	genreCountsForWatchlist,
	providerCountsForWatchlist,
	watchlistEntryFromSuggestion,
	type WatchlistEntry,
	type WatchStatus,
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

// 'few': too few unwatched films to be worth filtering (see hasFewUnwatched)
// — a plain grid plus a Suggested row instead. 'many': the filters, search
// and sort.
export type WatchlistHomeMode = 'few' | 'many';

const TITLE = 'What to watch?';

const unwatchedFilms = (count: number) => `unwatched film${count === 1 ? '' : 's'}`;

type WatchlistModeProps = {
	watchlist: WatchlistEntry[];
	gridStatus: ReturnType<typeof useGridWatchStatus>;
	unwatchedCount: number;
};

// The landing page for a returning visitor — someone who's already saved
// something to their watchlist. Rendered at '/' by app/page.tsx's
// dispatcher, which only mounts this once watchlist.length > 0, picks the
// mode once per visit and remounts this on any change to it — so this
// component doesn't need its own empty-watchlist guard or threshold, and
// neither mode's component ever sees the other's state.
export default function WatchlistHome({ mode }: { mode: WatchlistHomeMode }) {
	const { watchlist, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const gridStatus = useGridWatchStatus(setWatchStatus);
	// Counts a film the grid marked watched for the rest of the visit, even
	// once a filter change has let it leave the grid.
	const unwatchedCount = countQueued(watchlist, gridStatus.visitWatchedIds);

	return mode === 'few'
		? <FewUnwatchedHome watchlist={watchlist} gridStatus={gridStatus} unwatchedCount={unwatchedCount} watchStatus={watchStatus} />
		: <ManyUnwatchedHome watchlist={watchlist} gridStatus={gridStatus} unwatchedCount={unwatchedCount} />;
}

// No filters, so nothing ever lets a film marked watched leave the grid,
// and the stored filter state is deliberately neither read nor cleared: if
// the list grows into many mode, the visitor's last filters are still there.
function FewUnwatchedHome({
	watchlist,
	gridStatus: { pendingWatchedIds, changeStatus, changeEntryStatus },
	unwatchedCount,
	watchStatus,
}: WatchlistModeProps & { watchStatus: (filmId: number) => WatchStatus | undefined }) {
	const queue = useMemo(
		() => watchlist.filter(entry => isQueued(entry, pendingWatchedIds)).sort(compareByQueueSort('added')),
		[watchlist, pendingWatchedIds]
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
	const { seeds, suggestions, isLoading: isLoadingSuggestions } = useWatchlistSuggestions(seedSource, true);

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

	return (
		<>
			<PageHeading
				title={TITLE}
				subtitle={unwatchedCount === 0 ? 'Nothing unwatched on your list yet' : `${unwatchedCount} ${unwatchedFilms(unwatchedCount)}`}
			/>
			{queue.length > 0 && <WatchlistGrid entries={queue} onStatusChange={changeEntryStatus} />}
			<WatchlistSuggestions
				seeds={seeds}
				suggestions={suggestions}
				isLoading={isLoadingSuggestions}
				watchStatus={watchStatus}
				onStatusChange={handleSuggestionStatusChange}
			/>
		</>
	);
}

function ManyUnwatchedHome({
	watchlist,
	gridStatus: { pendingWatchedIds, changeEntryStatus, resetPending },
	unwatchedCount,
}: WatchlistModeProps) {
	const {
		moodFilter,
		setMoodFilter,
		genreFilter,
		setGenreFilter,
		providerFilter,
		setProviderFilter,
		hasActiveFilters,
		clearAll: handleClearAllFilters,
	} = useWatchlistFilterState();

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
	// mood/genre/provider filters themselves change.
	useEffect(() => {
		resetPending();
	}, [moodFilter, genreFilter, providerFilter, resetPending]);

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
	usePopstateAwareScrollReset([moodFilter, genreFilter, providerFilter, isFiltersOpen], isFiltersOpen);

	return (
		<>
			<PageHeading
				title={TITLE}
				subtitle={`${queueBeforeSearch.length} of ${unwatchedCount} ${unwatchedFilms(unwatchedCount)}`}
			/>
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
	);
}
