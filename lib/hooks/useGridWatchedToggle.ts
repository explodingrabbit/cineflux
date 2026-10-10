import { useCallback, useState } from 'react';
import type { WatchlistEntry } from '@/lib/watchlist';

// The landing page grids' own mark-watched checkbox: a film marked watched
// through it stays in the grid (dimmed) rather than vanishing, by being kept
// in pendingWatchedIds — see deriveFilteredWatchlistQueue. Unlike
// WatchlistPanel's usePendingWatched, there's no timer: nothing evicts an
// id except un-watching it or the caller's own resetPending.
export function useGridWatchedToggle(
	watchlist: WatchlistEntry[],
	markWatched: (filmId: number) => void,
	markUnwatched: (filmId: number) => void
) {
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());

	const resetPending = useCallback(() => setPendingWatchedIds(new Set()), []);

	const handleToggleWatched = (filmId: number) => {
		const entry = watchlist.find(e => e.filmId === filmId);
		if (!entry) return;
		if (entry.watchedAt) {
			markUnwatched(filmId);
			setPendingWatchedIds(prev => {
				if (!prev.has(filmId)) return prev;
				const next = new Set(prev);
				next.delete(filmId);
				return next;
			});
		} else {
			markWatched(filmId);
			setPendingWatchedIds(prev => new Set(prev).add(filmId));
		}
	};

	return { pendingWatchedIds, handleToggleWatched, resetPending };
}
