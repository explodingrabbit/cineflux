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

// setWatchStatus for the landing page's grid, and anything else on that page
// that can change a grid film's status (its Suggested row): a film marked
// watched stays in the grid (dimmed) rather than vanishing, by being kept in
// pendingWatchedIds. There's no timer: nothing evicts an id except
// un-watching or removing the film, or the caller's own resetPending.
//
// visitWatchedIds is the same set but untouched by resetPending, so it lasts
// the whole visit — for a count that should keep including those films after
// the grid itself has let them go.
export function useGridWatchStatus(setWatchStatus: SetWatchStatus) {
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());
	const [visitWatchedIds, setVisitWatchedIds] = useState<Set<number>>(new Set());

	// Returning the same set when nothing is pending lets React skip the
	// re-render; a fresh empty set here would re-render the whole page on
	// every filter change.
	const resetPending = useCallback(() => setPendingWatchedIds(prev => (prev.size === 0 ? prev : new Set())), []);

	const changeStatus: SetWatchStatus = useCallback((filmId, next, buildEntry) => {
		setWatchStatus(filmId, next, buildEntry);
		setPendingWatchedIds(prev => withStatusChange(prev, filmId, next));
		setVisitWatchedIds(prev => withStatusChange(prev, filmId, next));
	}, [setWatchStatus]);

	const changeEntryStatus = useCallback(
		(entry: WatchlistEntry, next: WatchStatus | undefined) => changeStatus(entry.filmId, next, () => entry),
		[changeStatus]
	);

	return { pendingWatchedIds, visitWatchedIds, changeStatus, changeEntryStatus, resetPending };
}
