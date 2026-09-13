'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

export type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
	release_date: string | null;
	viewedAt: string;
};

type FilmHistoryState = {
	entries: FilmHistoryEntry[];
	currentIndex: number;
};

const STORAGE_KEY = 'cineflux:film-history-v2'; // v2: shape changed from a bare array to {entries, currentIndex}
const EMPTY_STATE: FilmHistoryState = { entries: [], currentIndex: -1 };

// The strip only shows this many entries, most-recently-viewed first —
// everything past it stays in storage (for a future full-history recovery
// path) but is capped out of what renders.
const MAX_VISIBLE_HISTORY = 10;

// Hard ceiling on how many entries the trail can hold in storage at all —
// without this, localStorage would grow forever. Pruning happens on write
// (see pruneStoredHistory below), so it's enforced the next time a film is
// viewed rather than retroactively on read.
const MAX_STORED_HISTORY = 300;

// Entries recorded before viewedAt existed have no timestamp — treat them
// as older than everything else so they're the first to fall out of a cap,
// rather than backfilling a fake time.
const viewedAtMs = (entry: FilmHistoryEntry) => Date.parse(entry.viewedAt) || 0;

// Keeps the trail's own order (insertion position, not recency) — only
// drops whichever entries aren't among the `limit` most recently viewed.
const keepMostRecent = (entries: FilmHistoryEntry[], limit: number) => {
	if (entries.length <= limit) return entries;
	const keepIds = new Set(
		[...entries]
			.sort((a, b) => viewedAtMs(b) - viewedAtMs(a))
			.slice(0, limit)
			.map(entry => entry.id)
	);
	return entries.filter(entry => keepIds.has(entry.id));
};

const visibleHistory = (entries: FilmHistoryEntry[]) => keepMostRecent(entries, MAX_VISIBLE_HISTORY);

const pruneStoredHistory = (state: FilmHistoryState): FilmHistoryState => {
	const entries = keepMostRecent(state.entries, MAX_STORED_HISTORY);
	if (entries.length === state.entries.length) return state;
	const currentId = state.entries[state.currentIndex]?.id;
	return { entries, currentIndex: entries.findIndex(entry => entry.id === currentId) };
};

const readHistory = (): FilmHistoryState => {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return EMPTY_STATE;
		const parsed = JSON.parse(raw);
		if (!parsed || !Array.isArray(parsed.entries) || typeof parsed.currentIndex !== 'number') {
			return EMPTY_STATE;
		}
		return parsed;
	} catch {
		return EMPTY_STATE;
	}
};

const writeHistory = (state: FilmHistoryState) => {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	} catch {
		// private mode / quota exceeded — degrade to non-persistent trail
	}
};

// Module-level singleton store, shared by every useFilmHistory() call site
// (currently FilmHeaderBar and the film detail page), so a mutation from one
// is immediately visible to the others — FilmHeaderBar is mounted once in
// the root layout and persists across /film/[id] navigations, so a
// per-hook-instance useState would leave it stale after a removal elsewhere.
let store = EMPTY_STATE;
let hydrated = false;
const listeners = new Set<() => void>();

const ensureHydrated = () => {
	if (hydrated || typeof window === 'undefined') return;
	store = readHistory();
	hydrated = true;
};

const subscribe = (listener: () => void) => {
	ensureHydrated();
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const getSnapshot = () => {
	ensureHydrated();
	return store;
};

const getServerSnapshot = () => EMPTY_STATE;

const setStore = (updater: (prev: FilmHistoryState) => FilmHistoryState) => {
	store = pruneStoredHistory(updater(store));
	writeHistory(store);
	listeners.forEach(listener => listener());
};

export const useFilmHistory = () => {
	const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const addEntry = useCallback((entry: Omit<FilmHistoryEntry, 'viewedAt'>) => {
		setStore(prev => {
			const viewedAt = new Date().toISOString();
			const existingIdx = prev.entries.findIndex(e => e.id === entry.id);

			if (existingIdx !== -1) {
				// Already in the trail — move the pointer and refresh its recency
				// stamp, but leave its position in the trail untouched.
				const entries = prev.entries.slice();
				entries[existingIdx] = { ...entries[existingIdx], viewedAt };
				return { entries, currentIndex: existingIdx };
			}

			// A genuinely new film always lands right after the currently
			// selected one. The trail can still get pruned afterwards (see
			// MAX_STORED_HISTORY/pruneStoredHistory), but never to make room
			// for this specific insert.
			const insertAt = prev.currentIndex + 1;
			const entries = [
				...prev.entries.slice(0, insertAt),
				{ ...entry, viewedAt },
				...prev.entries.slice(insertAt),
			];
			return { entries, currentIndex: insertAt };
		});
	}, []);

	const removeEntry = useCallback((id: number): FilmHistoryEntry | null => {
		let adjacent: FilmHistoryEntry | null = null;

		setStore(prev => {
			const idx = prev.entries.findIndex(e => e.id === id);
			if (idx === -1) return prev;

			const entries = prev.entries.filter(e => e.id !== id);
			// The entry that shifts into the removed slot is the natural
			// "adjacent" film to land on — falls back to the new last entry
			// when the removed one was last, or null when now empty.
			const landingIdx = Math.min(idx, entries.length - 1);
			adjacent = entries[landingIdx] ?? null;

			let currentIndex = prev.currentIndex;
			if (idx < prev.currentIndex) currentIndex -= 1;
			else if (idx === prev.currentIndex) currentIndex = landingIdx;

			return { entries, currentIndex };
		});

		return adjacent;
	}, []);

	// Derived and memoized on the underlying entries array so its identity
	// only changes when the trail actually changes, not on every unrelated
	// re-render of a consumer (e.g. FilmHistoryStrip's auto-scroll effect
	// depends on this list).
	const history = useMemo(() => visibleHistory(state.entries), [state.entries]);

	return { history, addEntry, removeEntry };
};
