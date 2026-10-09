'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FunnelIcon } from '@phosphor-icons/react';
import { useGenreFilter } from '@/lib/hooks/useGenreFilter';
import { useMoodFilter } from '@/lib/hooks/useMoodFilter';
import { useProviderFilter } from '@/lib/hooks/useProviderFilter';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import {
	EMPTY_MOOD_FILTER,
	EMPTY_PROVIDER_FILTER,
	genreCountsForWatchlist,
	isMoodFilterActive,
	isProviderFilterActive,
	joinWithOr,
	pickedMoodLabels,
	pickedProviderNames,
	providerCountsForWatchlist,
	useWatchlist,
} from '@/lib/watchlist';
import { deriveWatchlistQueue } from '@/lib/watchlist/queue';
import { useWatchlistProviderRefresh } from '@/lib/watchlist/sync';
import Button from './Button';
import FilterControls from './FilterControls';
import PageHeading from './PageHeading';
import styles from './ReturningUserHome.module.css';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';

// deriveWatchlistQueue takes this to know which watched entries are
// mid-undo-window (see WatchlistPanel) — a concept the match count below,
// used only for the filters dialog's own footer, has no equivalent of.
const EMPTY_PENDING_WATCHED_IDS: Set<number> = new Set();

// The landing page for a returning visitor — someone who's already saved
// something to their watchlist. Rendered at '/' by app/page.tsx's
// dispatcher, which only mounts this once watchlist.length > 0, so this
// component doesn't need its own empty-watchlist guard.
export default function ReturningUserHome() {
	const { watchlist } = useWatchlist();
	const [moodFilter, setMoodFilter] = useMoodFilter();
	const [genreFilter, setGenreFilter] = useGenreFilter();
	// Shared with WatchlistPanel.tsx's own filters view — picking a provider
	// here or in the header's Watchlist dialog updates the same remembered
	// selection either way.
	const [providerFilter, setProviderFilter] = useProviderFilter();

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

	// Same definition as the header's own Watchlist badge count (see
	// FilmHeaderBar) — watched films don't need attention.
	const unwatchedCount = watchlist.filter(entry => !entry.watchedAt).length;

	const genreCounts = useMemo(() => genreCountsForWatchlist(watchlist), [watchlist]);
	const providerCounts = useMemo(() => providerCountsForWatchlist(watchlist), [watchlist]);
	// matchCount is only for the filters dialog's own "N of M films match"
	// footer (every entry matching the current filters, watched or not).
	// queueBeforeSearch is the heading subtitle's own count below: just the
	// unwatched entries matching those same filters, ignoring the results
	// grid's own (separately debounced) search text — WatchlistResultsSection
	// derives its own, sort-order-dependent queue from the same filter state
	// independently.
	const { matchCount, queueBeforeSearch } = useMemo(
		() => deriveWatchlistQueue(watchlist, moodFilter, genreFilter, '', 'best', EMPTY_PENDING_WATCHED_IDS, providerFilter),
		[watchlist, moodFilter, genreFilter, providerFilter]
	);
	const filteredUnwatchedCount = queueBeforeSearch.length;

	const openFilters = () => {
		captureScrollPosition();
		setHasOpenedFilters(true);
		setIsFiltersOpen(true);
	};

	const handleClearAllFilters = () => {
		setMoodFilter(EMPTY_MOOD_FILTER);
		setGenreFilter([]);
		setProviderFilter(EMPTY_PROVIDER_FILTER);
	};

	const hasActiveFilters = isMoodFilterActive(moodFilter) || genreFilter.length > 0 || isProviderFilterActive(providerFilter);

	// Scrolls back to the heading whenever a filter changes, so picking one
	// further down the page (e.g. from the fixed mobile bar's dialog) doesn't
	// leave the results grid's new (shorter) content scrolled past. Skipped
	// on back/forward navigation to this page — same popstate-tracked
	// approach as /film/[id]'s own scroll reset — so returning here doesn't
	// fight the browser's own scroll-position restoration.
	const isPopNavigation = useRef(false);
	useEffect(() => {
		const onPopState = () => {
			isPopNavigation.current = true;
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);
	useEffect(() => {
		// Mood/genre/provider changes made inside the filters dialog land
		// here too (it's the same state), but scrolling while it's open is
		// both invisible (useScrollLock has the background pinned via
		// position: fixed) and pointless — useScrollLock's own cleanup
		// restores the pre-open scroll position the instant it closes,
		// which would just undo this anyway. Wait for isFiltersOpen to flip
		// back to false instead, so this runs (and wins — useScrollLock's
		// hook is called earlier in this component, so its effects run
		// first) right after that restore.
		if (isFiltersOpen) return;
		if (isPopNavigation.current) {
			isPopNavigation.current = false;
			return;
		}
		window.scrollTo(0, 0);
	}, [moodFilter, genreFilter, providerFilter, isFiltersOpen]);

	return (
		<>
			<PageHeading
				title="What to watch?"
				subtitle={`${filteredUnwatchedCount} of ${unwatchedCount} unwatched film${unwatchedCount === 1 ? '' : 's'}`}
			/>
			{/* A real DOM wrapper, not a Fragment — keeps WatchlistMoodFilterBar's
			    FilterSection the first child of ITS parent, so its :first-child
			    rule still strips its top border/margin even though PageHeading
			    now comes before it in <main>. */}
			<div className={styles.content}>
				<div className={styles.moodBarWrapper}>
					<WatchlistMoodFilterBar moodFilter={moodFilter} onChange={setMoodFilter} />
				</div>
				<div className={styles.filterBar}>
					{hasActiveFilters && (
						<FilterControls
							onEditAny={openFilters}
							facets={[
								{
									key: 'mood',
									label: 'Mood',
									picks: pickedMoodLabels(moodFilter),
									join: labels => labels.join(' · '),
									onEdit: openFilters,
									onClear: () => setMoodFilter(EMPTY_MOOD_FILTER)
								},
								{
									key: 'genre',
									label: 'Genre',
									picks: genreFilter,
									join: joinWithOr,
									onEdit: openFilters,
									onClear: () => setGenreFilter([]),
								},
								{
									key: 'providers',
									label: 'Watch providers',
									picks: pickedProviderNames(providerFilter, providerCounts),
									join: joinWithOr,
									onEdit: openFilters,
									// Switches filtering off without forgetting which providers
									// were picked — same "remembered independently of enabled"
									// behavior as ProviderFilterPanel's own switch (see
									// plans/filter-by-provider.md), not a provider-filter reset.
									onClear: () => setProviderFilter(prev => ({ ...prev, enabled: false })),
								},
							]}
						/>
					)}
					{/* Hidden on mobile (see ReturningUserHome.module.css) — the fixed
					    bottom bar (WatchlistMobileFilterBar) is that viewport's own
					    entry point into the filters dialog instead. */}
					<div className={styles.actions}>
						<button
							type="button"
							className={styles.clear}
							disabled={!hasActiveFilters}
							onClick={handleClearAllFilters}
						>
							Clear
						</button>
						<Button size="sm" icon={<FunnelIcon size={16} weight="regular" aria-hidden="true" />} onClick={openFilters}>
							More filters
						</Button>
					</div>
				</div>
				<WatchlistResultsSection
					watchlist={watchlist}
					moodFilter={moodFilter}
					genreFilter={genreFilter}
					providerFilter={providerFilter}
				/>
			</div>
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
