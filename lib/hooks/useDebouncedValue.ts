'use client';

import { useEffect, useState } from 'react';

/**
 * Returns `value`, but only after it's stopped changing for `delayMs` —
 * settles once the caller pauses (e.g. between keystrokes) rather than on
 * every intermediate change. The caller's own input should stay bound to
 * the raw, undebounced value so typing itself never feels laggy; only the
 * expensive reaction to it (filtering, refetching, scroll resets, ...)
 * should read the debounced value this returns.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
	const [debounced, setDebounced] = useState(value);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);
		return () => clearTimeout(timer);
	}, [value, delayMs]);

	return debounced;
}
