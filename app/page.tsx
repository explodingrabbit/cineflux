'use client';

import { useWatchlist } from '@/lib/watchlist';
import NewUserHome from '@/components/NewUserHome';
import ReturningUserHome from '@/components/ReturningUserHome';
import styles from './page.module.css';

// Both layouts live at this one URL — a returning visitor (someone with
// a saved watchlist) and a first-time visitor see different pages, kept as
// separate components, dispatched here rather than split across two
// routes. watchlist.length is client/localStorage-only, so this has to be
// a Client Component to decide between them: a returning visitor's first
// paint briefly shows NewUserHome (the server/hydration snapshot is always
// empty) before flipping once the client reads the real list.
export default function Home() {
	const { watchlist } = useWatchlist();

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				{watchlist.length > 0 ? <ReturningUserHome /> : <NewUserHome />}
			</main>
		</div>
	);
}
