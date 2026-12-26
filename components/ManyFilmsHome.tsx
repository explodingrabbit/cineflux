'use client';

import { useEffect } from 'react';
import { useJustWatchedFilms } from '@/lib/hooks/useJustWatchedFilms';
import { useOwnUpvotesWithSignIn } from '@/lib/hooks/useUpvotesWithSignIn';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import { useWatchlistFilterView } from '@/lib/hooks/useWatchlistFilterView';
import { isMoodFilterActive } from '@/lib/watchlist';
import { countQueued } from '@/lib/watchlist/queue';
import { useWatchlistProviderRefresh } from '@/lib/watchlist/providerRefresh';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import SharedHistorySection from './SharedHistorySection';
import SignInPromptDialog from './SignInPromptDialog';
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
	const { watchlist, setWatchStatus } = useSyncedWatchlist();

	const { justWatchedIds, watchedThisVisitIds, changeEntryStatus, releaseJustWatched } = useJustWatchedFilms(setWatchStatus);
	const {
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
		gridInputs,
	} = useWatchlistFilterView(watchlist, justWatchedIds);

	const { upvotes, prompt: upvotePrompt } = useOwnUpvotesWithSignIn();
	const { region } = useUserRegion(hasOpenedFilters);
	useWatchlistProviderRefresh(hasOpenedFilters, region);

	useEffect(() => {
		releaseJustWatched();
	}, [filters, releaseJustWatched]);

	const suggestedRow = useWatchlistSuggestions(watchlist, true, setWatchStatus, watchedThisVisitIds);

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

	return (
		<>
			<WatchlistHomeHeading
				unwatchedCount={unwatchedCount}
				filteredCount={queueBeforeSearch.length}
				onJumpToSuggestions={jumpToSuggestions}
				canShare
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
				filters={gridInputs.filters}
				queueBeforeSearch={gridInputs.queueBeforeSearch}
				unscoredQueue={gridInputs.unscoredQueue}
				onStatusChange={changeEntryStatus}
				upvotes={upvotes}
			/>
			<WatchlistSuggestions {...suggestedRow} />
			<SharedHistorySection />
			{upvotePrompt && <SignInPromptDialog {...upvotePrompt} />}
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
				totalCount={unwatchedCount}
				unscoredCount={isMoodFilterActive(filters.mood) ? unscoredQueue.length : 0}
			/>
		</>
	);
}
