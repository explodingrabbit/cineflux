'use client';

import { useState, type ReactNode } from 'react';
import FewFilmsHome from '@/components/FewFilmsHome';
import ManyFilmsHome from '@/components/ManyFilmsHome';
import JsonLd from '@/components/JsonLd';
import NewUserHome from '@/components/NewUserHome';
import { websiteJsonLd } from '@/lib/site-metadata';
import { hasFewUnwatched } from '@/lib/watchlist/queue';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import styles from './page.module.css';

// 'few': too few unwatched films to be worth filtering — a plain grid instead.
// 'many': the filters, search and sort. Both end with a Suggested row.
type HomeMode = 'few' | 'many';

// Both landing pages live at this one URL, dispatched here rather than split
// across routes. The watchlist is client/localStorage-only, so this has to be
// a Client Component: a returning visitor's first paint briefly shows
// NewUserHome (the server/hydration snapshot is always empty) before
// flipping once the client reads the real list.
//
// Once the list is known (loaded, and synced if signed in), the few/many
// choice holds for the rest of the visit — so marking films watched, or
// adding suggestions, can't switch the page out from under the visitor. It's
// made afresh on the next visit, when a sync starts (signing in can bring in
// a whole other list), or after the list empties.
export default function Home() {
	const { watchlist, isLoading } = useSyncedWatchlist();
	const liveMode: HomeMode = hasFewUnwatched(watchlist) ? 'few' : 'many';
	const [settledMode, setSettledMode] = useState<HomeMode | null>(null);

	// Adjusted during render rather than in an effect, so the settled mode
	// is in place for the very render the list becomes known.
	const shouldSettle = !isLoading && watchlist.length > 0;
	if (shouldSettle !== (settledMode !== null)) {
		setSettledMode(shouldSettle ? liveMode : null);
	}
	const mode = settledMode ?? liveMode;

	// A mode change (while the list is still loading) mounts the other home
	// afresh rather than carrying one mode's state — an open filters dialog's
	// scroll lock, just-watched films — into the other.
	let landingPage: ReactNode;
	if (watchlist.length === 0) {
		landingPage = <NewUserHome />;
	} else {
		if (mode === 'few') {
			landingPage = <FewFilmsHome />;
		} else {
			landingPage = <ManyFilmsHome />;
		}
	}

	return (
		<div className={styles.page}>
			<JsonLd data={websiteJsonLd()} />
			<main className={styles.main}>{landingPage}</main>
		</div>
	);
}
