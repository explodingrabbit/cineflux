import { useCallback, useState } from 'react';
import { isWatchedStatus, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';

export type SetWatchStatus = (filmId: number, next: WatchStatus | undefined, buildEntry: () => WatchlistEntry) => void;

const withStatusChange = (ids: Set<number>, filmId: number, next: WatchStatus | undefined) => {
	if (isWatchedStatus(next)) return ids.has(filmId) ? ids : new Set(ids).add(filmId);
	if (!ids.has(filmId)) return ids;
	const without = new Set(ids);
	without.delete(filmId);
	return without;
};

// Watch-status changes on the landing page. A film marked watched stays in
// the grid (dimmed) until it's un-watched, removed or released.
export function useJustWatchedFilms(setWatchStatus: SetWatchStatus) {
	const [justWatchedIds, setJustWatchedIds] = useState<Set<number>>(new Set());
	const [watchedThisVisitIds, setWatchedThisVisitIds] = useState<Set<number>>(new Set());

	// Returning the same set when it's already empty lets React skip the
	// re-render; a fresh empty set here would re-render the whole page on
	// every filter change.
	const releaseJustWatched = useCallback(() => setJustWatchedIds(prev => (prev.size === 0 ? prev : new Set())), []);

	const changeStatus: SetWatchStatus = useCallback((filmId, next, buildEntry) => {
		setWatchStatus(filmId, next, buildEntry);
		setJustWatchedIds(prev => withStatusChange(prev, filmId, next));
		setWatchedThisVisitIds(prev => withStatusChange(prev, filmId, next));
	}, [setWatchStatus]);

	const changeEntryStatus = useCallback(
		(entry: WatchlistEntry, next: WatchStatus | undefined) => changeStatus(entry.filmId, next, () => entry),
		[changeStatus]
	);

	return { justWatchedIds, watchedThisVisitIds, changeStatus, changeEntryStatus, releaseJustWatched };
}
