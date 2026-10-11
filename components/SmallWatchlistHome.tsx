'use client';

import { useMemo } from 'react';
import { useGridWatchedToggle } from '@/lib/hooks/useGridWatchedToggle';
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
import { markSessionAdded, unmarkSessionAdded, useWithoutSessionAdded } from '@/lib/watchlist/session-added';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import PageHeading from './PageHeading';
import WatchlistGrid from './WatchlistGrid';
import WatchlistSuggestions from './WatchlistSuggestions';

// The landing page for a returning visitor with only a few films (see
// isSmallWatchlist) — too few to be worth filtering, so this is
// ReturningUserHome without any filters, plus a Suggested row. Stored filter
// state is deliberately neither read nor cleared: if the list grows past the
// threshold, the visitor's last filters are still there.
//
// A suggestion added from the Suggested row joins the grid straight away,
// but stays in the row (and out of the seeds) until the next page load —
// see session-added.ts.
export default function SmallWatchlistHome() {
	const { watchlist, markWatched, markUnwatched, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { pendingWatchedIds, handleToggleWatched } = useGridWatchedToggle(watchlist, markWatched, markUnwatched);
	const { seeds, suggestions } = useWatchlistSuggestions(useWithoutSessionAdded(watchlist), true);

	// Includes pending-watched films, so the count always matches the grid.
	const queue = useMemo(
		() => deriveFilteredWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], pendingWatchedIds, EMPTY_PROVIDER_FILTER)
			.queueBeforeSearch
			.sort(compareByQueueSort('added')),
		[watchlist, pendingWatchedIds]
	);

	const handleSuggestionStatusChange = (film: RecommendedFilm, next: WatchStatus | undefined) => {
		// The eye on an added suggestion: the same flip as the grid's own, so
		// a film marked watched here stays in the grid (dimmed) too.
		if (watchStatus(film.id) !== undefined && next !== undefined) {
			handleToggleWatched(film.id);
			return;
		}
		if (next === undefined) unmarkSessionAdded(film.id);
		else markSessionAdded(film.id);
		setWatchStatus(film.id, next, () => watchlistEntryFromSuggestion(film));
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
				<WatchlistGrid entries={queue} onToggleWatched={handleToggleWatched} />
			)}
			<WatchlistSuggestions
				seeds={seeds}
				suggestions={suggestions}
				watchStatus={watchStatus}
				onStatusChange={handleSuggestionStatusChange}
			/>
		</>
	);
}
