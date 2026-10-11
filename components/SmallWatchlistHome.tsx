'use client';

import { useMemo, useState } from 'react';
import { useGridWatchStatus } from '@/lib/hooks/useGridWatchStatus';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import type { RecommendedFilm } from '@/lib/suggestions/types';
import {
	compareByQueueSort,
	EMPTY_MOOD_FILTER,
	EMPTY_PROVIDER_FILTER,
	watchlistEntryFromSuggestion,
	type WatchStatus,
} from '@/lib/watchlist';
import { deriveFilteredWatchlistQueue } from '@/lib/watchlist/queue';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import PageHeading from './PageHeading';
import WatchlistGrid from './WatchlistGrid';
import WatchlistSuggestions from './WatchlistSuggestions';

// The landing page for a returning visitor with only a few films (see
// isSmallWatchlist) — too few to be worth filtering, so this is
// ReturningUserHome without any filters, plus a Suggested row. Stored filter
// state is deliberately neither read nor cleared: if the list grows past the
// threshold, the visitor's last filters are still there.
export default function SmallWatchlistHome() {
	const { watchlist, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { pendingWatchedIds, changeStatus } = useGridWatchStatus(setWatchStatus);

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

	// Includes pending-watched films, so the count always matches the grid.
	const queue = useMemo(
		() => deriveFilteredWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], pendingWatchedIds, EMPTY_PROVIDER_FILTER)
			.queueBeforeSearch
			.sort(compareByQueueSort('added')),
		[watchlist, pendingWatchedIds]
	);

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
				title="What to watch?"
				subtitle={queue.length === 0
					? 'Nothing unwatched on your list yet'
					: `${queue.length} unwatched film${queue.length === 1 ? '' : 's'}`}
			/>
			{queue.length > 0 && (
				<WatchlistGrid
					entries={queue}
					onStatusChange={(entry, next) => changeStatus(entry.filmId, next, () => entry)}
				/>
			)}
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
