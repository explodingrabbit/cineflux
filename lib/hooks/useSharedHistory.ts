'use client';

import { useMemo } from 'react';
import { onSignOut } from '@/lib/cognito/client';
import { createPersistedStore } from '@/lib/createStore';
import { isShareId } from '@/lib/watchlist/shareId';

// A shared watchlist as it was when this browser last opened it.
export type SharedHistoryEntry = {
	shareId: string;
	// null when the link has no name.
	name: string | null;
	// Unwatched films.
	filmCount: number;
	// Up to MAX_POSTERS, in the list's own order (newest added first); null for
	// a film without a poster.
	posterPaths: (string | null)[];
	// ISO timestamp of the last visit that loaded the list.
	viewedAt: string;
};

type SharedHistoryState = { entries: unknown[] };

export const STORAGE_KEY = 'cineflux:shared-history';
export const MAX_SHARED_HISTORY = 10;
export const MAX_POSTERS = 4;

const EMPTY_STATE: SharedHistoryState = { entries: [] };

const isSharedHistoryEntry = (value: unknown): value is SharedHistoryEntry => {
	if (typeof value !== 'object' || value === null) return false;
	const entry = value as Record<string, unknown>;
	return (
		typeof entry.shareId === 'string' &&
		isShareId(entry.shareId) &&
		(entry.name === null || typeof entry.name === 'string') &&
		typeof entry.filmCount === 'number' &&
		Array.isArray(entry.posterPaths) &&
		entry.posterPaths.every(path => path === null || typeof path === 'string') &&
		typeof entry.viewedAt === 'string'
	);
};

// Only the outer shape is checked on load. A bad entry is dropped on its own
// as it's read, rather than costing the whole list.
const isSharedHistoryState = (value: unknown): value is SharedHistoryState =>
	typeof value === 'object' && value !== null && Array.isArray((value as SharedHistoryState).entries);

const historyStore = createPersistedStore<SharedHistoryState>(STORAGE_KEY, {
	fallback: EMPTY_STATE,
	isValid: isSharedHistoryState,
});

// Newest first.
const validEntries = (state: SharedHistoryState): SharedHistoryEntry[] => state.entries.filter(isSharedHistoryEntry);

export const recordVisit = (snapshot: Omit<SharedHistoryEntry, 'viewedAt'>) => {
	const entry: SharedHistoryEntry = {
		...snapshot,
		posterPaths: snapshot.posterPaths.slice(0, MAX_POSTERS),
		viewedAt: new Date().toISOString(),
	};
	const others = validEntries(historyStore.get()).filter(e => e.shareId !== snapshot.shareId);
	historyStore.set({ entries: [entry, ...others].slice(0, MAX_SHARED_HISTORY) });
};

export const removeEntry = (shareId: string) => {
	const entries = validEntries(historyStore.get());
	if (!entries.some(e => e.shareId === shareId)) return;
	historyStore.set({ entries: entries.filter(e => e.shareId !== shareId) });
};

// So the next person to use this browser doesn't see which lists the previous
// account opened.
export const clearSharedHistory = () => {
	historyStore.set(EMPTY_STATE);
};

// Registered at module load rather than inside the hook, so the listener is
// in place before any sign-out can happen.
onSignOut(clearSharedHistory);

export const __resetSharedHistoryForTests = historyStore.reset;

// Newest first. Empty on the server and the first client render.
export const useSharedHistory = (): SharedHistoryEntry[] => {
	const state = historyStore.useValue();
	return useMemo(() => validEntries(state), [state]);
};
