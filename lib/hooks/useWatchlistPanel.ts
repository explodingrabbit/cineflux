'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type WatchlistPanelView = 'list' | 'filters';

type WatchlistPanelState = {
	isOpen: boolean;
	view: WatchlistPanelView;
	// Captured by openWatchlistPanel itself (see its own comment) — read by
	// whichever component renders the scroll lock (FilmHeaderBar) via
	// useScrollLock's presetScrollY param.
	scrollY: number;
};

// Module-level singleton, same pattern as useWatchlist's own store — the
// Watchlist dialog can now be opened from more than one place in the tree
// (the header's Watchlist button, and the landing page's "More filters"
// button), so "is it open" and "which view" can no longer live as local
// state owned by whichever component happens to render <WatchlistPanel>.
let state: WatchlistPanelState = { isOpen: false, view: 'list', scrollY: 0 };
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

// Captures window.scrollY synchronously, inside this call rather than from
// an effect — useScrollLock requires that (see its own doc comment), since
// a parent's effect runs after a child's, and the dialog's own open effect
// can itself move scroll (e.g. via focus) before a parent's effect would
// get a chance to capture it. Centralizing the capture here, rather than in
// a ref owned by one particular caller, is what lets any caller trigger the
// same correct behavior.
export const openWatchlistPanel = (view: WatchlistPanelView = 'list'): void => {
	state = { isOpen: true, view, scrollY: window.scrollY };
	notify();
};

export const setWatchlistPanelView = (view: WatchlistPanelView): void => {
	state = { ...state, view };
	notify();
};

export const closeWatchlistPanel = (): void => {
	state = { ...state, isOpen: false };
	notify();
};

// Test-only escape hatch, same purpose as useWatchlist's __resetWatchlistForTests.
export const __resetWatchlistPanelForTests = (): void => {
	state = { isOpen: false, view: 'list', scrollY: 0 };
	listeners.clear();
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const getSnapshot = () => state;
const EMPTY_STATE: WatchlistPanelState = { isOpen: false, view: 'list', scrollY: 0 };
const getServerSnapshot = () => EMPTY_STATE;

export function useWatchlistPanel() {
	const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	return {
		isOpen: snapshot.isOpen,
		view: snapshot.view,
		scrollY: snapshot.scrollY,
		open: useCallback(openWatchlistPanel, []),
		setView: useCallback(setWatchlistPanelView, []),
		close: useCallback(closeWatchlistPanel, []),
	};
}
