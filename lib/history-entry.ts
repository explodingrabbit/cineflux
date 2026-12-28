'use client';

// Entries pushed with the page's own URL, to give an overlay its own step in
// history, each marked with a key of the overlay's that says what's open on
// it. Next.js's own wrapper copies its router state into the entry, which it
// needs to handle Back and Forward onto it.
export const markHistoryEntry = (key: string, value: unknown, method: 'pushState' | 'replaceState'): void => {
	window.history[method]({ [key]: value }, '');
};

export const historyEntryValue = (entryState: unknown, key: string): unknown =>
	(entryState as Record<string, unknown> | null)?.[key];

const checkedKeys = new Set<string>();

/**
 * A reload keeps an overlay's entry current but not the overlay, which isn't
 * reopened by a reload. Stepping back to the page's own entry keeps Back to
 * one step. `steps` says how many entries back that is, from the loaded
 * entry's value for `key`. Runs once per page load for each key, not again
 * for a remount.
 */
export function stepBackFromReloadedEntry(key: string, steps: (value: unknown) => number): void {
	if (checkedKeys.has(key)) return;
	checkedKeys.add(key);
	const count = steps(historyEntryValue(window.history.state, key));
	if (count > 0) window.history.go(-count);
}

export const __resetReloadCheckForTests = (key: string) => {
	checkedKeys.delete(key);
};
