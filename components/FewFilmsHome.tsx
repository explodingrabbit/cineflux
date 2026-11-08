'use client';

import { useMemo } from 'react';
import { useJustWatchedFilms } from '@/lib/hooks/useJustWatchedFilms';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import { compareByQueueSort } from '@/lib/watchlist';
import { countQueued, isQueued } from '@/lib/watchlist/queue';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import WatchlistGrid from './WatchlistGrid';
import WatchlistHomeHeading from './WatchlistHomeHeading';
import WatchlistSuggestions from './WatchlistSuggestions';

// The landing page for a returning visitor with too few unwatched films to be
// worth filtering: a plain grid, newest first, plus a Suggested row.
export default function FewFilmsHome() {
	const { watchlist, watchStatus, setWatchStatus } = useSyncedWatchlist();
	const { justWatchedIds, watchedThisVisitIds, changeStatus, changeEntryStatus } = useJustWatchedFilms(setWatchStatus);

	const queue = useMemo(
		() => watchlist.filter(entry => isQueued(entry, justWatchedIds)).sort(compareByQueueSort('added')),
		[watchlist, justWatchedIds]
	);
	const suggestedRow = useWatchlistSuggestions(watchlist, true, changeStatus, watchedThisVisitIds);

	return (
		<>
			<WatchlistHomeHeading unwatchedCount={countQueued(watchlist, watchedThisVisitIds)} />
			{queue.length > 0 && <WatchlistGrid entries={queue} onStatusChange={changeEntryStatus} />}
			<WatchlistSuggestions {...suggestedRow} watchStatus={watchStatus} />
		</>
	);
}
