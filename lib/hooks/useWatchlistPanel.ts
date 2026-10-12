'use client';

import { useCallback, useSyncExternalStore } from 'react';

type WatchlistPanelState = {
	isOpen: boolean;
	// Captured by openWatchlistPanel itself — read by whichever component
	// renders the scroll lock, as its preset scroll position.
	scrollY: number;
};

// Module-level singleton — the Watchlist dialog is globally mounted rather
// than owned by whichever component wants to open it, so "is it open" has to
// live outside any one component's local state.
let state: WatchlistPanelState = { isOpen: false, scrollY: 0 };
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

// Captures window.scrollY synchronously, inside this call rather than from
// an effect — the scroll lock requires that, since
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
