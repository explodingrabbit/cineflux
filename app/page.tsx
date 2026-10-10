'use client';

import { useWatchlist } from '@/lib/watchlist';
import NewUserHome from '@/components/NewUserHome';
import ReturningUserHome from '@/components/ReturningUserHome';
import SmallWatchlistHome from '@/components/SmallWatchlistHome';
import { isSmallWatchlist } from '@/lib/watchlist/small-list';
import styles from './page.module.css';

// All three layouts live at this one URL — a first-time visitor, a
// returning visitor with only a few films (no filters, plus suggestions —
// see isSmallWatchlist), and one with a full watchlist see different pages,
// kept as separate components, dispatched here rather than split across
// routes. watchlist.length is client/localStorage-only, so this has to be
// a Client Component to decide between them: a returning visitor's first
// paint briefly shows NewUserHome (the server/hydration snapshot is always
// empty) before flipping once the client reads the real list.
export default function Home() {
	const { watchlist } = useWatchlist();

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				{watchlist.length === 0
					? <NewUserHome />
					: isSmallWatchlist(watchlist) ? <SmallWatchlistHome /> : <ReturningUserHome />}
			</main>
		</div>
	);
}
