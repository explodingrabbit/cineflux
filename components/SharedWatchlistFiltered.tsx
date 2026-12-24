'use client';

import { useState } from 'react';
import type { UpvotesState } from '@/lib/hooks/useUpvotes';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import { useWatchlistFilterView } from '@/lib/hooks/useWatchlistFilterView';
import { isMoodFilterActive, type FilmTone, type FiltersDialogStart, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import type { SharedFilm } from '@/lib/watchlist/shared';
import { useSharedEntries, useSharedFilmProviders } from '@/lib/watchlist/sharedEnrichment';
import WatchlistFilterBar from './WatchlistFilterBar';
import WatchlistFiltersDialog from './WatchlistFiltersDialog';
import WatchlistHomeHeading from './WatchlistHomeHeading';
import WatchlistMobileFilterBar from './WatchlistMobileFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';

// Every shared film is unwatched, and nothing is marked watched on the page.
const NO_JUST_WATCHED_IDS: Set<number> = new Set();

type SharedWatchlistFilteredProps = {
	shareId: string;
	films: SharedFilm[];
	tones: ReadonlyMap<number, FilmTone>;
	statusByFilmId: ReadonlyMap<number, WatchStatus>;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
	upvotes: UpvotesState;
};

// A shared list long enough to filter: the same heading, filters, search and
// sort as What to watch, with the visitor's own picks.
export default function SharedWatchlistFiltered({ shareId, films, tones, statusByFilmId, onStatusChange, upvotes }: SharedWatchlistFilteredProps) {
	// The filter view's own flag for this comes too late: the providers feed
	// the entries it's built from. Sticky once true, as there.
	const [shouldLoadProviders, setShouldLoadProviders] = useState(false);
	const { region } = useUserRegion(shouldLoadProviders);
	const providers = useSharedFilmProviders(shareId, films, shouldLoadProviders, region);
	const entries = useSharedEntries(films, tones, providers);

	const {
		filters,
		setFilters,
		isFiltersOpen,
		filtersStartAt,
		openFilters: openFilterView,
		closeFilters,
		optionCounts,
		queueBeforeSearch,
		unscoredQueue,
		gridInputs,
	} = useWatchlistFilterView(entries, NO_JUST_WATCHED_IDS);

	const openFilters = (startAt?: FiltersDialogStart) => {
		openFilterView(startAt);
		setShouldLoadProviders(true);
	};

	return (
		<>
			<WatchlistHomeHeading unwatchedCount={films.length} filteredCount={queueBeforeSearch.length} />
			<WatchlistFilterBar
				filters={filters}
				onFiltersChange={setFilters}
				moodCounts={optionCounts.mood}
				providerCounts={optionCounts.provider}
				onOpenFilters={openFilters}
			/>
			<WatchlistResultsSection
				watchlist={entries}
				filters={gridInputs.filters}
				queueBeforeSearch={gridInputs.queueBeforeSearch}
				unscoredQueue={gridInputs.unscoredQueue}
				onStatusChange={onStatusChange}
				statusByFilmId={statusByFilmId}
				unrankedSort="shuffled"
				shuffleKey={shareId}
				upvotes={upvotes}
				groupByUpvotesByDefault
			/>
			<WatchlistMobileFilterBar moodFilter={filters.mood} onOpenFilters={openFilters} />
			<WatchlistFiltersDialog
				isOpen={isFiltersOpen}
				startAt={filtersStartAt}
				onClose={closeFilters}
				filters={filters}
				onFiltersChange={setFilters}
				moodCounts={optionCounts.mood}
				genreCounts={optionCounts.genre}
				providerCounts={optionCounts.provider}
				matchCount={queueBeforeSearch.length}
				totalCount={films.length}
				unscoredCount={isMoodFilterActive(filters.mood) ? unscoredQueue.length : 0}
			/>
		</>
	);
}
