'use client';

import { useEffect } from 'react';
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
	// Whether the open sheet pushed a history entry of its own, so Back
	// closes it rather than leaving the page.
	historyEntry: boolean;
};

const CLOSED: Omit<HeaderSheetState, 'scrollY'> = { open: null, searchQuery: '', historyEntry: false };

// The sheets are mounted once, globally, rather than by whichever control
// opens them, so whether one is open can't live in that control.
const sheetStore = createStore<HeaderSheetState>({ ...CLOSED, scrollY: 0 });

// Set while a history.back() of our own is on its way, so its popstate
// isn't taken for the user pressing Back.
let isPoppingOwnEntry = false;

// Only on a phone, where a sheet covers the whole screen and reads as a
// page of its own.
const sheetsPushHistory = () => window.matchMedia('(max-width: 768px)').matches;

/**
 * `fromLink`: opened by a link to the page with the sheet open, which takes
 * care of its own history, so the sheet pushes no entry.
 *
 * Captures window.scrollY synchronously, inside this call rather than from
 * an effect: a parent's effect runs after a child's, and the dialog's own
 * open effect can itself move scroll (e.g. via focus) before then. Switching
 * from one sheet to the other keeps the first capture, and the first sheet's
 * history entry, so one Back still returns to the page underneath.
 */
export const openHeaderSheet = (sheet: HeaderSheet, searchQuery = '', { fromLink = false } = {}): void => {
	const state = sheetStore.get();
	if (state.open) {
		sheetStore.set({ ...state, open: sheet, searchQuery });
		return;
	}

	const historyEntry = !fromLink && sheetsPushHistory();
	if (historyEntry) {
		isPoppingOwnEntry = false;
		window.history.pushState({ cinefluxSheet: true }, '');
	}
	sheetStore.set({ open: sheet, scrollY: window.scrollY, searchQuery, historyEntry });
};

// A no-op unless `sheet` is the open one, so a dialog's own `close` event,
// which also fires when switching to the other sheet, can't close that one.
// Closes at once rather than waiting for the popstate, so the sheet can't
// stay open if the browser never delivers one.
export const closeHeaderSheet = (sheet: HeaderSheet): void => {
	const state = sheetStore.get();
	if (state.open !== sheet) return;
	sheetStore.set({ ...state, ...CLOSED });
	if (state.historyEntry) {
		isPoppingOwnEntry = true;
		window.history.back();
	}
};

export const toggleHeaderSheet = (sheet: HeaderSheet): void => {
	if (sheetStore.get().open === sheet) closeHeaderSheet(sheet);
	else openHeaderSheet(sheet);
};

/**
 * For a link followed from inside a sheet. Popping the sheet's entry would
 * race the navigation, so the sheet just closes here, and the link replaces
 * the entry instead: pass `replace` to it and call `onClick` from its click.
 */
export function useHeaderSheetLink() {
	const { open, historyEntry } = sheetStore.useValue();
	return {
		replace: open !== null && historyEntry,
		onClick: () => {
			const state = sheetStore.get();
			if (state.open) sheetStore.set({ ...state, ...CLOSED });
		},
	};
}

/** Closes the open sheet when Back pops its history entry. Mount once. */
export function useHeaderSheetHistory() {
	useEffect(() => {
		const onPopState = () => {
			if (isPoppingOwnEntry) {
				isPoppingOwnEntry = false;
				return;
			}
			const state = sheetStore.get();
			if (state.open && state.historyEntry) sheetStore.set({ ...state, ...CLOSED });
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);
}

export const __resetHeaderSheetForTests = () => {
	sheetStore.reset();
	isPoppingOwnEntry = false;
};

export function useHeaderSheet() {
	return sheetStore.useValue();
}
