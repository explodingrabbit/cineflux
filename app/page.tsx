'use client';

import { useState } from 'react';
import NewUserHome from '@/components/NewUserHome';
import ReturningUserHome from '@/components/ReturningUserHome';
import SmallWatchlistHome from '@/components/SmallWatchlistHome';
import { isSmallWatchlist } from '@/lib/watchlist/small-list';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './page.module.css';

type Layout = 'small' | 'full';

// All three layouts live at this one URL — a first-time visitor, a
// returning visitor with only a few films (no filters, plus suggestions —
// see isSmallWatchlist), and one with a full watchlist see different pages,
// kept as separate components, dispatched here rather than split across
// routes. watchlist.length is client/localStorage-only, so this has to be
// a Client Component to decide between them: a returning visitor's first
// paint briefly shows NewUserHome (the server/hydration snapshot is always
// empty) before flipping once the client reads the real list.
//
// Once the list is known (loaded, and synced if signed in), the small/full
// choice holds for the rest of the visit — so adding films from
// SmallWatchlistHome's own Suggested row can't switch the page out from
// under the visitor. It's made afresh on the next visit (this component
// remounting), when a sync starts (signing in can bring in a whole other
// list), or after the list empties.
export default function Home() {
	const { watchlist, isLoading } = useSyncedWatchlist();
	const liveLayout: Layout = isSmallWatchlist(watchlist) ? 'small' : 'full';
	const [settledLayout, setSettledLayout] = useState<Layout | null>(null);

	// Adjusted during render rather than in an effect, so the settled layout
	// is in place for the very render the list becomes known.
	const shouldSettle = !isLoading && watchlist.length > 0;
	if (shouldSettle !== (settledLayout !== null)) {
		setSettledLayout(shouldSettle ? liveLayout : null);
	}
	const layout = settledLayout ?? liveLayout;

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				{watchlist.length === 0
					? <NewUserHome />
					: layout === 'small' ? <SmallWatchlistHome /> : <ReturningUserHome />}
			</main>
		</div>
	);
}
