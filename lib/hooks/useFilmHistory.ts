'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
	release_date: string | null;
};

type FilmHistoryState = {
	entries: FilmHistoryEntry[];
	currentIndex: number;
};

const STORAGE_KEY = 'cineflux:film-history-v2'; // v2: shape changed from a bare array to {entries, currentIndex}
const EMPTY_STATE: FilmHistoryState = { entries: [], currentIndex: -1 };

const readHistory = (): FilmHistoryState => {
	try {
		const raw = window.sessionStorage.getItem(STORAGE_KEY);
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
		window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
	store = updater(store);
	writeHistory(store);
	listeners.forEach(listener => listener());
};

export const useFilmHistory = () => {
	const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const addEntry = useCallback((entry: FilmHistoryEntry) => {
		setStore(prev => {
			const existingIdx = prev.entries.findIndex(e => e.id === entry.id);

			if (existingIdx !== -1) {
				// Already in the trail — just move the pointer, leave its position untouched.
				return { entries: prev.entries, currentIndex: existingIdx };
			}

			// A genuinely new film always lands right after the currently
			// selected one — history is never truncated or dropped to make room.
			const insertAt = prev.currentIndex + 1;
			const entries = [
				...prev.entries.slice(0, insertAt),
				entry,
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

	return { history: state.entries, addEntry, removeEntry };
};
