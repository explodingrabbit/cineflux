'use client';

import { createStore } from '@/lib/createStore';

export type HeaderSheet = 'search' | 'watchlist';

type HeaderSheetState = {
	// At most one sheet is open: opening one closes the other.
	open: HeaderSheet | null;
	// The page's scroll position when the first sheet opened, read by
	// whichever component renders the scroll lock.
	scrollY: number;
	// What the search sheet opens pre-filled with.
	searchQuery: string;
};

// The sheets are mounted once, globally, rather than by whichever control
// opens them, so whether one is open can't live in that control.
const sheetStore = createStore<HeaderSheetState>({ open: null, scrollY: 0, searchQuery: '' });

// Captures window.scrollY synchronously, inside this call rather than from
// an effect: a parent's effect runs after a child's, and the dialog's own
// open effect can itself move scroll (e.g. via focus) before then. Switching
// from one sheet to the other keeps the first capture, since the page is
// already pinned by the scroll lock and reads as scrolled to the top.
export const openHeaderSheet = (sheet: HeaderSheet, searchQuery = ''): void => {
	const state = sheetStore.get();
	sheetStore.set({
		open: sheet,
		scrollY: state.open ? state.scrollY : window.scrollY,
		searchQuery,
	});
};

// A no-op unless `sheet` is the open one, so a dialog's own `close` event,
// which also fires when switching to the other sheet, can't close that one.
export const closeHeaderSheet = (sheet: HeaderSheet): void => {
	const state = sheetStore.get();
	if (state.open !== sheet) return;
	sheetStore.set({ ...state, open: null, searchQuery: '' });
};

export const toggleHeaderSheet = (sheet: HeaderSheet): void => {
	if (sheetStore.get().open === sheet) closeHeaderSheet(sheet);
	else openHeaderSheet(sheet);
};

export const __resetHeaderSheetForTests = sheetStore.reset;

export function useHeaderSheet() {
	return sheetStore.useValue();
}
