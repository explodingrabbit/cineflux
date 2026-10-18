'use client';

import { useCallback, useMemo } from 'react';
import { onSignOut } from '@/lib/cognito/client';
import { createPersistedStore } from '@/lib/createStore';

export type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
	release_date: string | null;
	viewedAt: string;
};

type FilmHistoryState = {
	// Committed DISPLAY order — oldest first, newest last — not necessarily
	// an exact sort by `viewedAt` at every instant. Revisiting a currently
	// visible entry bumps its `viewedAt` in place without moving it, so the
	// array only gets fully re-sorted at the next sync point: a genuinely
	// new film, or a revisit of an entry buried outside the visible window
	// (see `addEntry` below). That gap between "timestamp" and "position"
	// for a visible entry is what keeps the strip from reordering under the
	// user mid-browse.
	entries: FilmHistoryEntry[];
};

// Exported so tests can assert against the real cap/key values directly
// instead of duplicating these numbers.
export const STORAGE_KEY = 'cineflux:film-history-v3';
const EMPTY_STATE: FilmHistoryState = { entries: [] };

// The strip only shows this many entries, most-recently-viewed first —
// everything past it stays in storage (for a future full-history recovery
// path) but is capped out of what renders. Also doubles as the boundary
// `addEntry` uses to decide whether a revisited entry is currently on
// screen at all (see the "isCurrentlyVisible" check below).
export const MAX_VISIBLE_HISTORY = 10;

// Hard ceiling on how many entries the trail can hold in storage at all —
// without this, localStorage would grow forever. Only ever enforced where a
// new entry is added (see `addEntry`'s new-film branch) — a revisit can't
// grow the array, so there's nothing to prune on that path.
export const MAX_STORED_HISTORY = 300;

const isFilmHistoryState = (value: unknown): value is FilmHistoryState =>
	typeof value === 'object' && value !== null && Array.isArray((value as FilmHistoryState).entries);

const historyStore = createPersistedStore<FilmHistoryState>(STORAGE_KEY, {
	fallback: EMPTY_STATE,
	isValid: isFilmHistoryState,
});

const setStore = (updater: (prev: FilmHistoryState) => FilmHistoryState) => {
	historyStore.set(updater(historyStore.get()));
};

// Wipes the trail on sign-out so the next person to use this browser doesn't
// see what the previous account was browsing.
export const clearFilmHistory = () => {
	setStore(() => EMPTY_STATE);
};

// Registered at module load rather than inside the hook, so the listener is
// in place before any sign-out can happen.
onSignOut(clearFilmHistory);

export const __resetFilmHistoryForTests = historyStore.reset;

export const useFilmHistory = () => {
	const state = historyStore.useValue();

	const addEntry = useCallback((entry: Omit<FilmHistoryEntry, 'viewedAt'>) => {
		setStore(prev => {
			const now = new Date().toISOString();
			const existingIdx = prev.entries.findIndex(e => e.id === entry.id);
			// "Exists in storage" isn't the same as "has a tile on screen right
			// now" — an entry can sit in the store well outside the visible
			// window (e.g. revisited via a link from an unrelated film's page).
			// Deferring a reorder only matters to stop a *visible* tile from
			// jumping; a buried entry has nothing on screen to jump, so it
			// should resync immediately instead of waiting on some unrelated
			// future sync point that might not come for a long time.
			const isCurrentlyVisible = existingIdx !== -1 && existingIdx >= prev.entries.length - MAX_VISIBLE_HISTORY;

			if (isCurrentlyVisible) {
				// VISIBLE REVISIT — bump the timestamp in place without
				// reordering, so the tile doesn't jump around the strip while
				// browsing back and forth through existing history. Pruning
				// eligibility becomes accurate immediately; display order
				// catches up at the next sync point below.
				const entries = prev.entries.map((e, i) => (i === existingIdx ? { ...e, viewedAt: now } : e));
				return { entries };
			}

			// SYNC POINT — either a genuinely new film, or a revisit of an
			// entry currently buried outside the visible window. Every
			// timestamp bump that's accumulated silently on a visible revisit
			// since the last sync gets caught up here too, in the same
			// re-sort. Sorted ascending (oldest first) so array order matches
			// left-to-right display directly, with no reversal needed at
			// render time — whichever entry this touches gets `now` as its
			// timestamp, the largest value, so it naturally sorts last
			// (rightmost), extending the trail forward.
			const withUpdated =
				existingIdx !== -1
					? prev.entries.map((e, i) => (i === existingIdx ? { ...e, viewedAt: now } : e))
					: [...prev.entries, { ...entry, viewedAt: now }];
			const resorted = withUpdated.sort((a, b) => a.viewedAt.localeCompare(b.viewedAt));
			// Only ever runs against an array that was just freshly sorted, so
			// this only ever trims the real oldest (leftmost) entries — never
			// from the middle of a not-yet-resorted array.
			const entries = resorted.slice(-MAX_STORED_HISTORY);
			return { entries };
		});
	}, []);

	// Derived and memoized on the underlying entries array so its identity
	// only changes when the trail actually changes, not on every unrelated
	// re-render of a consumer. `entries` is already in display order (oldest
	// first), so the visible slice is simply its most recent tail.
	const history = useMemo(() => state.entries.slice(-MAX_VISIBLE_HISTORY), [state.entries]);

	// The full stored trail (up to MAX_STORED_HISTORY), not just the
	// display-capped slice above — for a consumer like search autocomplete
	// that wants to match against everything the user has ever viewed, not
	// only the handful currently shown on the strip. `state.entries` is
	// already a stable reference from the external store, so no separate
	// memoization is needed here.
	const allHistory = state.entries;

	return { history, allHistory, addEntry };
};
