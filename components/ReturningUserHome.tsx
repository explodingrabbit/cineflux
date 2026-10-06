'use client';

import { useMemo, useState } from 'react';
import { useLocalStorageState } from '@/lib/hooks/useLocalStorageState';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import {
	EMPTY_PROVIDER_FILTER,
	genreCountsForWatchlist,
	isProviderFilter,
	providerCountsForWatchlist,
	useWatchlist,
	useWatchlistMoodFilter,
	type GenreFilter,
	type ProviderFilter,
} from '@/lib/watchlist';
import { deriveWatchlistQueue } from '@/lib/watchlist/queue';
import { useWatchlistProviderRefresh } from '@/lib/watchlist/sync';
import PageHeading from './PageHeading';
import styles from './ReturningUserHome.module.css';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';

// Shared with WatchlistPanel.tsx's own filters view — picking a provider
// here or in the header's Watchlist dialog updates the same remembered
// selection either way.
const PROVIDER_FILTER_STORAGE_KEY = 'cineflux:watchlist-provider-filter';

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
	const [moodFilter, setMoodFilter] = useWatchlistMoodFilter();
	const [genreFilter, setGenreFilter] = useState<GenreFilter>([]);
	// Unlike moodFilter/genreFilter above, this one's meant to survive a
	// reload, same rationale (and storage key) as WatchlistPanel's own.
	const [providerFilter, setProviderFilter] = useLocalStorageState<ProviderFilter>(
		PROVIDER_FILTER_STORAGE_KEY,
		EMPTY_PROVIDER_FILTER,
		isProviderFilter
	);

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
	// Only for the filters dialog's own "N of M films match" footer —
	// WatchlistResultsSection derives its own (sort-order-dependent) queue
	// from the same filter state independently.
	const { matchCount } = useMemo(
		() => deriveWatchlistQueue(watchlist, moodFilter, genreFilter, '', 'best', EMPTY_PENDING_WATCHED_IDS, providerFilter),
		[watchlist, moodFilter, genreFilter, providerFilter]
	);

	const openFilters = () => {
		captureScrollPosition();
		setHasOpenedFilters(true);
		setIsFiltersOpen(true);
	};

	return (
		<>
			<PageHeading
				title="What to watch?"
				subtitle={`${unwatchedCount} unwatched film${unwatchedCount === 1 ? '' : 's'} on your watchlist`}
			/>
			{/* A real DOM wrapper, not a Fragment — keeps WatchlistMoodFilterBar's
			    FilterSection the first child of ITS parent, so its :first-child
			    rule still strips its top border/margin even though PageHeading
			    now comes before it in <main>. */}
			<div className={styles.content}>
				<div className={styles.moodBarWrapper}>
					<WatchlistMoodFilterBar
						moodFilter={moodFilter}
						onChange={setMoodFilter}
						onMoreFilters={openFilters}
					/>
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
