import { useCallback, useState } from 'react';
import type { WatchlistEntry, WatchStatus } from '@/lib/watchlist';

export type SetWatchStatus = (filmId: number, next: WatchStatus | undefined, buildEntry: () => WatchlistEntry) => void;

const withStatusChange = (ids: Set<number>, filmId: number, next: WatchStatus | undefined) => {
	if (next === 'watched') return ids.has(filmId) ? ids : new Set(ids).add(filmId);
	if (!ids.has(filmId)) return ids;
	const without = new Set(ids);
	without.delete(filmId);
	return without;
};

// setWatchStatus (see useSyncedWatchlist) for the landing page's grid, and
// anything else on that page that can change a grid film's status (its
// Suggested row): a film marked watched stays in the grid (dimmed) rather
// than vanishing, by being kept in pendingWatchedIds — see
// deriveFilteredWatchlistQueue. Unlike WatchlistPanel's usePendingWatched,
// there's no timer: nothing evicts an id except un-watching or removing the
// film, or the caller's own resetPending.
//
// visitWatchedIds is the same set but untouched by resetPending, so it lasts
// the whole visit — for a count that should keep including those films after
// the grid itself has let them go (WatchlistHome's heading subtitle).
export function useGridWatchStatus(setWatchStatus: SetWatchStatus) {
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());
	const [visitWatchedIds, setVisitWatchedIds] = useState<Set<number>>(new Set());

	const resetPending = useCallback(() => setPendingWatchedIds(new Set()), []);

	const changeStatus: SetWatchStatus = (filmId, next, buildEntry) => {
		setWatchStatus(filmId, next, buildEntry);
		setPendingWatchedIds(prev => withStatusChange(prev, filmId, next));
		setVisitWatchedIds(prev => withStatusChange(prev, filmId, next));
	};

	// changeStatus for a film already on the watchlist (a grid card), which
	// is its own entry.
	const changeEntryStatus = (entry: WatchlistEntry, next: WatchStatus | undefined) =>
		changeStatus(entry.filmId, next, () => entry);

	return { pendingWatchedIds, visitWatchedIds, changeStatus, changeEntryStatus, resetPending };
}
