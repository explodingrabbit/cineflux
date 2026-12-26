'use client';

import { useMemo } from 'react';
import { useJustWatchedFilms } from '@/lib/hooks/useJustWatchedFilms';
import { useOwnUpvotesWithSignIn } from '@/lib/hooks/useUpvotesWithSignIn';
import { useWatchlistSuggestions } from '@/lib/hooks/useWatchlistSuggestions';
import { compareByQueueSort } from '@/lib/watchlist';
import { countQueued, isQueued } from '@/lib/watchlist/queue';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import SharedHistorySection from './SharedHistorySection';
import SignInPromptDialog from './SignInPromptDialog';
import WatchlistGrid from './WatchlistGrid';
import WatchlistHomeHeading from './WatchlistHomeHeading';
import WatchlistSuggestions from './WatchlistSuggestions';

// The landing page for a returning visitor with too few unwatched films to be
// worth filtering: a plain grid, newest first, then a Suggested row.
export default function FewFilmsHome() {
	const { watchlist, setWatchStatus } = useSyncedWatchlist();
	const { justWatchedIds, watchedThisVisitIds, changeEntryStatus } = useJustWatchedFilms(setWatchStatus);

	const queue = useMemo(
		() => watchlist.filter(entry => isQueued(entry, justWatchedIds)).sort(compareByQueueSort('added')),
		[watchlist, justWatchedIds]
	);
	const { upvotes, prompt: upvotePrompt } = useOwnUpvotesWithSignIn();
	const suggestedRow = useWatchlistSuggestions(watchlist, true, setWatchStatus, watchedThisVisitIds);

	return (
		<>
			<WatchlistHomeHeading unwatchedCount={countQueued(watchlist, watchedThisVisitIds)} canShare />
			{queue.length > 0 && <WatchlistGrid entries={queue} onStatusChange={changeEntryStatus} upvotes={upvotes} />}
			<WatchlistSuggestions {...suggestedRow} />
			<SharedHistorySection />
			{upvotePrompt && <SignInPromptDialog {...upvotePrompt} />}
		</>
	);
}
