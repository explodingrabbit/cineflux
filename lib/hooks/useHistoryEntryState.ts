'use client';

import { useCallback, useState } from 'react';

const readEntry = <T,>(key: string, initialValue: T, isValid: (value: unknown) => value is T): T => {
	if (typeof window === 'undefined') return initialValue;
	const stored: unknown = window.history.state?.[key];
	return isValid(stored) ? stored : initialValue;
};

/**
 * A useState whose value is kept on the current history entry, so it's back
 * after Back, Forward or a reload, while a fresh link to the same page starts
 * from `initialValue`.
 *
 * Read once, on mount, with no server snapshot: only for components that
 * don't render during hydration, or the two could mismatch.
 *
 * Best-effort: Next can rewrite an entry without custom state when it has to
 * refetch the page, e.g. on going back after a reload elsewhere. The mounted
 * component keeps its value then, but a later return starts afresh.
 */
export function useHistoryEntryState<T>(key: string, initialValue: T, isValid: (value: unknown) => value is T) {
	const [value, setValue] = useState(() => readEntry(key, initialValue, isValid));

	const setEntryValue = useCallback((next: T) => {
		setValue(next);
		// The rest of the entry's state is the router's, which reloads the page
		// on Back to an entry that has lost it.
		window.history.replaceState({ ...window.history.state, [key]: next }, '');
	}, [key]);

	return [value, setEntryValue] as const;
}
