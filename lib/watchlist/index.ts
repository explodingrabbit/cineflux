'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type WatchlistEntry = {
	filmId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	addedAt: string;
};

const STORAGE_KEY = 'cineflux:watchlist';

const readWatchlist = (): WatchlistEntry[] => {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

const writeWatchlist = (entries: WatchlistEntry[]) => {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
	} catch {
		// private mode / quota exceeded — degrade to non-persistent list
	}
};

// Module-level singleton store, shared by every useWatchlist() call site —
// the film detail sidebar button and the header panel are never in a
// descendant relationship, so a mutation from one must be visible to the
// other without either of them re-reading localStorage on a timer.
let store: WatchlistEntry[] = [];
let hydrated = false;
const listeners = new Set<() => void>();

const ensureHydrated = () => {
	if (hydrated || typeof window === 'undefined') return;
	store = readWatchlist();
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

const EMPTY_WATCHLIST: WatchlistEntry[] = [];
const getServerSnapshot = (): WatchlistEntry[] => EMPTY_WATCHLIST;

const setStore = (updater: (prev: WatchlistEntry[]) => WatchlistEntry[]) => {
	store = updater(store);
	writeWatchlist(store);
	listeners.forEach(listener => listener());
};

// Test-only escape hatch: the module-level singleton above (`store`,
// `hydrated`) is what lets every useWatchlist() call site share state, but
// that same singleton would otherwise leak between test cases. Not used by
// application code.
export const __resetWatchlistForTests = () => {
	store = [];
	hydrated = false;
	listeners.clear();
};

export const getWatchlist = (): WatchlistEntry[] => getSnapshot();

export const isInWatchlist = (filmId: number): boolean =>
	getSnapshot().some(entry => entry.filmId === filmId);

export const addToWatchlist = (entry: WatchlistEntry): void => {
	setStore(prev => (prev.some(e => e.filmId === entry.filmId) ? prev : [...prev, entry]));
};

export const removeFromWatchlist = (filmId: number): void => {
	setStore(prev => prev.filter(e => e.filmId !== filmId));
};

// Overwrites the whole local list — used to adopt the server's merged
// result after a sign-in sync, once DynamoDB becomes the source of truth.
export const replaceWatchlist = (entries: WatchlistEntry[]): void => {
	setStore(() => entries);
};

export const useWatchlist = () => {
	const watchlist = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const add = useCallback((entry: WatchlistEntry) => addToWatchlist(entry), []);
	const remove = useCallback((filmId: number) => removeFromWatchlist(filmId), []);
	const isSaved = useCallback((filmId: number) => watchlist.some(e => e.filmId === filmId), [watchlist]);

	return { watchlist, addToWatchlist: add, removeFromWatchlist: remove, isInWatchlist: isSaved };
};
