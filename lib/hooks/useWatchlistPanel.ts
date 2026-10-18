'use client';

import { useCallback } from 'react';
import { createStore } from '@/lib/createStore';

type WatchlistPanelState = {
	isOpen: boolean;
	// Captured by openWatchlistPanel itself — read by whichever component
	// renders the scroll lock, as its preset scroll position.
	scrollY: number;
};

// The Watchlist dialog is mounted once, globally, rather than by whichever
// component opens it, so whether it's open can't live in that component.
const panelStore = createStore<WatchlistPanelState>({ isOpen: false, scrollY: 0 });

// Captures window.scrollY synchronously, inside this call rather than from
// an effect — the scroll lock requires that, since
// a parent's effect runs after a child's, and the dialog's own open effect
// can itself move scroll (e.g. via focus) before a parent's effect would
// get a chance to capture it. Centralizing the capture here, rather than in
// a ref owned by one particular caller, is what lets any caller trigger the
// same correct behavior.
export const openWatchlistPanel = (): void => {
	panelStore.set({ isOpen: true, scrollY: window.scrollY });
};

export const closeWatchlistPanel = (): void => {
	panelStore.set({ ...panelStore.get(), isOpen: false });
};

export const __resetWatchlistPanelForTests = panelStore.reset;

export function useWatchlistPanel() {
	const snapshot = panelStore.useValue();

	return {
		isOpen: snapshot.isOpen,
		scrollY: snapshot.scrollY,
		open: useCallback(openWatchlistPanel, []),
		close: useCallback(closeWatchlistPanel, []),
	};
}
