'use client';

import { useCallback, useSyncExternalStore } from 'react';

type WatchlistPanelState = {
	isOpen: boolean;
	// Captured by openWatchlistPanel itself (see its own comment) — read by
	// whichever component renders the scroll lock (FilmHeaderBar) via
	// useScrollLock's presetScrollY param.
	scrollY: number;
};

// Module-level singleton, same pattern as useWatchlist's own store — the
// Watchlist dialog is globally mounted (in FilmHeaderBar) rather than owned
// by whichever component wants to open it, so "is it open" has to live
// outside any one component's local state.
let state: WatchlistPanelState = { isOpen: false, scrollY: 0 };
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

// Captures window.scrollY synchronously, inside this call rather than from
// an effect — useScrollLock requires that (see its own doc comment), since
// a parent's effect runs after a child's, and the dialog's own open effect
// can itself move scroll (e.g. via focus) before a parent's effect would
// get a chance to capture it. Centralizing the capture here, rather than in
// a ref owned by one particular caller, is what lets any caller trigger the
// same correct behavior.
export const openWatchlistPanel = (): void => {
	state = { isOpen: true, scrollY: window.scrollY };
	notify();
};

export const closeWatchlistPanel = (): void => {
	state = { ...state, isOpen: false };
	notify();
};

// Test-only escape hatch, same purpose as useWatchlist's __resetWatchlistForTests.
export const __resetWatchlistPanelForTests = (): void => {
	state = { isOpen: false, scrollY: 0 };
	listeners.clear();
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const getSnapshot = () => state;
const EMPTY_STATE: WatchlistPanelState = { isOpen: false, scrollY: 0 };
const getServerSnapshot = () => EMPTY_STATE;

export function useWatchlistPanel() {
	const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	return {
		isOpen: snapshot.isOpen,
		scrollY: snapshot.scrollY,
		open: useCallback(openWatchlistPanel, []),
		close: useCallback(closeWatchlistPanel, []),
	};
}
