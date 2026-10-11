import { useCallback, useState } from 'react';
import type { WatchlistEntry, WatchStatus } from '@/lib/watchlist';

type SetWatchStatus = (filmId: number, next: WatchStatus | undefined, buildEntry: () => WatchlistEntry) => void;

// setWatchStatus (see useSyncedWatchlist) for the landing page's grid, and
// anything else on that page that can change a grid film's status (its
// Suggested row): a film marked watched stays in the grid (dimmed) rather
// than vanishing, by being kept in pendingWatchedIds — see
// deriveFilteredWatchlistQueue. Unlike WatchlistPanel's usePendingWatched,
// there's no timer: nothing evicts an id except un-watching or removing the
// film, or the caller's own resetPending.
export function useGridWatchStatus(setWatchStatus: SetWatchStatus) {
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());

	const resetPending = useCallback(() => setPendingWatchedIds(new Set()), []);

	const changeStatus: SetWatchStatus = (filmId, next, buildEntry) => {
		setWatchStatus(filmId, next, buildEntry);
		setPendingWatchedIds(prev => {
			if (next === 'watched') return prev.has(filmId) ? prev : new Set(prev).add(filmId);
			if (!prev.has(filmId)) return prev;
			const without = new Set(prev);
			without.delete(filmId);
			return without;
		});
	};

	return { pendingWatchedIds, changeStatus, resetPending };
}
