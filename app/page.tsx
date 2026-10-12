'use client';

import { useState } from 'react';
import NewUserHome from '@/components/NewUserHome';
import WatchlistHome, { type WatchlistHomeMode } from '@/components/WatchlistHome';
import { isSmallWatchlist } from '@/lib/watchlist/small-list';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './page.module.css';

// Both landing pages live at this one URL — a first-time visitor sees
// NewUserHome, a returning one WatchlistHome (in few mode with only a few
// films — no filters, plus suggestions, see isSmallWatchlist — or many
// mode), dispatched here rather than split across routes. watchlist.length
// is client/localStorage-only, so this has to be a Client Component to
// decide between them: a returning visitor's first paint briefly shows
// NewUserHome (the server/hydration snapshot is always empty) before
// flipping once the client reads the real list.
//
// Once the list is known (loaded, and synced if signed in), the few/many
// choice holds for the rest of the visit — so adding films from few mode's
// own Suggested row can't switch the page out from under the visitor. It's
// made afresh on the next visit (this component remounting), when a sync
// starts (signing in can bring in a whole other list), or after the list
// empties.
export default function Home() {
	const { watchlist, isLoading } = useSyncedWatchlist();
	const liveMode: WatchlistHomeMode = isSmallWatchlist(watchlist) ? 'few' : 'many';
	const [settledMode, setSettledMode] = useState<WatchlistHomeMode | null>(null);

	// Adjusted during render rather than in an effect, so the settled mode
	// is in place for the very render the list becomes known.
	const shouldSettle = !isLoading && watchlist.length > 0;
	if (shouldSettle !== (settledMode !== null)) {
		setSettledMode(shouldSettle ? liveMode : null);
	}

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				{watchlist.length === 0 ? <NewUserHome /> : <WatchlistHome mode={settledMode ?? liveMode} />}
			</main>
		</div>
	);
}
