'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

// A film marked watched stays visible in the queue for this long (with an
// Undo affordance in place of its usual actions) before it actually moves to
// the collapsed Watched section — the panel is small and accidental clicks
// are easy, so it shouldn't vanish the instant it's tapped.
const UNDO_WINDOW_MS = 4000;

// Self-contained "mark watched, but linger with an Undo option" state
// machine for WatchlistPanel's queue rows. pendingFocusRestore is owned by
// the caller (it also gets set by the unrelated "unwatch from the Watched
// section" action) — this hook only writes to it once a mark's undo window
// naturally expires and its row is about to disappear from the queue.
export const usePendingWatched = (
	markWatched: (filmId: number) => void,
	markUnwatched: (filmId: number) => void,
	pendingFocusRestore: RefObject<boolean>
) => {
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());
	const pendingTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
	// So the just-marked row's Undo button (or a just-undone row's Mark
	// watched button) can claim focus once it (re)appears, instead of focus
	// silently falling back to <body>.
	const justMarkedFilmId = useRef<number | null>(null);
	const justUndoneFilmId = useRef<number | null>(null);

	useEffect(() => {
		const timers = pendingTimers.current;
		return () => timers.forEach(timer => clearTimeout(timer));
	}, []);

	const handleMarkWatched = (filmId: number) => {
		markWatched(filmId);
		justMarkedFilmId.current = filmId;
		setPendingWatchedIds(prev => new Set(prev).add(filmId));

		const timer = setTimeout(() => {
			pendingTimers.current.delete(filmId);
			pendingFocusRestore.current = true;
			setPendingWatchedIds(prev => {
				const next = new Set(prev);
				next.delete(filmId);
				return next;
			});
		}, UNDO_WINDOW_MS);
		pendingTimers.current.set(filmId, timer);
	};

	const handleUndoWatched = (filmId: number) => {
		const timer = pendingTimers.current.get(filmId);
		if (timer) {
			clearTimeout(timer);
			pendingTimers.current.delete(filmId);
		}
		justUndoneFilmId.current = filmId;
		setPendingWatchedIds(prev => {
			const next = new Set(prev);
			next.delete(filmId);
			return next;
		});
		markUnwatched(filmId);
	};

	return {
		pendingWatchedIds,
		justMarkedFilmId,
		justUndoneFilmId,
		markWatched: handleMarkWatched,
		undoWatched: handleUndoWatched,
	};
};
