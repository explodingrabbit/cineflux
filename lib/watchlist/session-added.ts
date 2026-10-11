import { useMemo, useSyncExternalStore } from 'react';
import type { WatchlistEntry } from './index';

// Films added from the small-watchlist landing page's Suggested row during
// this page load. They join that page's grid straight away, but until a
// reload they're left out of what shapes the page itself — so an added
// suggestion also stays put in the Suggested row (rather than vanishing from
// it, or reshuffling the row by becoming a new seed), and can't tip the page
// past SMALL_WATCHLIST_MAX_FILMS into the full filtered layout mid-visit. A
// module-level store rather than React state since app/page.tsx (choosing
// the layout) and SmallWatchlistHome (below it) both need to agree on it.
let ids: ReadonlySet<number> = new Set();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const getSnapshot = () => ids;

const update = (next: Set<number>) => {
	ids = next;
	listeners.forEach(listener => listener());
};

export const markSessionAdded = (filmId: number): void => {
	if (ids.has(filmId)) return;
	update(new Set(ids).add(filmId));
};

export const unmarkSessionAdded = (filmId: number): void => {
	if (!ids.has(filmId)) return;
	const next = new Set(ids);
	next.delete(filmId);
	update(next);
};

// Returns `watchlist` itself when nothing's been added, so a memoized
// consumer doesn't see a new array for no reason.
export const withoutSessionAdded = (watchlist: WatchlistEntry[], added: ReadonlySet<number>): WatchlistEntry[] =>
	added.size === 0 ? watchlist : watchlist.filter(entry => !added.has(entry.filmId));

export const useWithoutSessionAdded = (watchlist: WatchlistEntry[]): WatchlistEntry[] => {
	const added = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
	return useMemo(() => withoutSessionAdded(watchlist, added), [watchlist, added]);
};

// Test-only escape hatch, same rationale as the other __reset*ForTests
// helpers in this module's siblings.
export const __resetSessionAddedForTests = () => {
	ids = new Set();
	listeners.clear();
};
