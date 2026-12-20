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

// A sheet's history entry has the page's own URL, and carries which sheet it
// belongs to. Whatever entry Back or Forward lands on, the open sheet is made
// to match it.
const SHEET_KEY = 'cinefluxSheet';

const sheetInEntry = (entryState: unknown): HeaderSheet | null => {
	const sheet = (entryState as Record<string, unknown> | null)?.[SHEET_KEY];
	if (sheet === 'search' || sheet === 'watchlist') return sheet;
	return null;
};

// Next.js's own wrapper copies its router state into the entry, which it
// needs to handle Back and Forward onto it.
const markEntry = (sheet: HeaderSheet, method: 'pushState' | 'replaceState') => {
	window.history[method]({ [SHEET_KEY]: sheet }, '');
};

// The reload check below runs once per page load, not again for a remount.
let hasCheckedLoadedEntry = false;

// Only on a phone, where a sheet covers the whole screen and reads as a
// page of its own.
const sheetsPushHistory = () => window.matchMedia('(max-width: 768px)').matches;

/**
 * A no-op for the sheet that's already open, so tapping its own button in
 * the action bar leaves it as it is.
 *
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
	if (state.open === sheet) return;
	if (state.open) {
		if (state.historyEntry) markEntry(sheet, 'replaceState');
		sheetStore.set({ ...state, open: sheet, searchQuery });
		return;
	}

	const historyEntry = !fromLink && sheetsPushHistory();
	if (historyEntry) markEntry(sheet, 'pushState');
	sheetStore.set({ open: sheet, scrollY: window.scrollY, searchQuery, historyEntry });
};

// A no-op unless `sheet` is the open one, so a dialog's own `close` event,
// which also fires when switching to the other sheet, can't close that one.
// Closes at once rather than waiting for the popstate, so the sheet can't
// stay open if the browser never delivers one; the page's entry that the pop
// lands on then matches already.
export const closeHeaderSheet = (sheet: HeaderSheet): void => {
	const state = sheetStore.get();
	if (state.open !== sheet) return;
	sheetStore.set({ ...state, ...CLOSED });
	if (state.historyEntry) window.history.back();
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

/**
 * Opens or closes the sheets to match the history entry Back or Forward
 * lands on. Mount once.
 */
export function useHeaderSheetHistory() {
	useEffect(() => {
		// A reload keeps a sheet's entry current but not the sheet, which, like
		// a ?search= link, isn't reopened by a reload. Stepping back to the
		// page's own entry keeps Back to one step.
		if (!hasCheckedLoadedEntry) {
			hasCheckedLoadedEntry = true;
			if (sheetInEntry(window.history.state)) window.history.back();
		}

		const onPopState = (event: PopStateEvent) => {
			const sheet = sheetInEntry(event.state);
			const state = sheetStore.get();
			if (sheet) {
				if (state.open !== sheet) {
					sheetStore.set({
						open: sheet,
						scrollY: state.open ? state.scrollY : window.scrollY,
						searchQuery: '',
						historyEntry: true,
					});
				}
			} else if (state.open && state.historyEntry) {
				sheetStore.set({ ...state, ...CLOSED });
			}
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);
}

export const __resetHeaderSheetForTests = () => {
	sheetStore.reset();
	hasCheckedLoadedEntry = false;
};

export function useHeaderSheet() {
	return sheetStore.useValue();
}
