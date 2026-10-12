'use client';

import { useCallback, useSyncExternalStore } from 'react';

type Entry<T> = {
	value: T;
	hydrated: boolean;
	listeners: Set<() => void>;
};

const registry = new Map<string, Entry<unknown>>();

const readStored = <T,>(key: string, fallback: T, isValid: (value: unknown) => boolean): T => {
	try {
		const raw = window.localStorage.getItem(key);
		if (raw === null) return fallback;
		const parsed = JSON.parse(raw);
		return isValid(parsed) ? (parsed as T) : fallback;
	} catch {
		return fallback;
	}
};

const writeStored = <T,>(key: string, value: T): void => {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// private mode / quota exceeded — degrades to a non-persistent session
	}
};

const getEntry = <T,>(key: string, initialValue: T): Entry<T> => {
	let entry = registry.get(key) as Entry<T> | undefined;
	if (!entry) {
		entry = { value: initialValue, hydrated: false, listeners: new Set() };
		registry.set(key, entry);
	}
	return entry;
};

// The module-level registry above would otherwise leak between test cases.
export const __resetLocalStorageStateForTests = () => {
	registry.clear();
};

/**
 * A useState whose value is mirrored to localStorage under `key`, read back
 * on next load, and shared across every component reading that same key —
 * for a per-browser preference that should survive a reload (e.g. the
 * watchlist's provider filter picks) but doesn't need a bespoke store of
 * its own the way the watchlist or film history do.
 *
 * SSR-safe via useSyncExternalStore's getServerSnapshot: localStorage is
 * only ever read client-side, after hydration — a value depending on this
 * starts at `initialValue` for the very first (server-matching) render and
 * picks up the stored value right after mounting, without a hydration
 * mismatch warning.
 *
 * `isValid` guards against a stale or malformed stored value (e.g. from an
 * earlier version of this state's shape) — it's checked before the parsed
 * value is trusted, falling back to `initialValue` otherwise. Defaults to
 * accepting anything.
 */
export function useLocalStorageState<T>(
	key: string,
	initialValue: T,
	isValid: (value: unknown) => boolean = () => true
) {
	const entry = getEntry(key, initialValue);

	const ensureHydrated = useCallback(() => {
		if (entry.hydrated || typeof window === 'undefined') return;
		entry.value = readStored(key, entry.value, isValid);
		entry.hydrated = true;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key, entry]);

	const subscribe = useCallback((listener: () => void) => {
		ensureHydrated();
		entry.listeners.add(listener);
		return () => entry.listeners.delete(listener);
	}, [entry, ensureHydrated]);

	// Also hydrates here, not just in subscribe: useSyncExternalStore calls
	// getSnapshot again right after subscribing to check whether the value
	// changed underneath the just-rendered one — that's what actually
	// surfaces the stored value shortly after mount. Hydrating only in
	// subscribe (as it alone wouldn't trigger that follow-up call) would
	// silently update `entry.value` without ever telling React to re-render.
	const getSnapshot = useCallback(() => {
		ensureHydrated();
		return entry.value;
	}, [entry, ensureHydrated]);
	const getServerSnapshot = useCallback(() => initialValue, [initialValue]);

	const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const setValue = useCallback((updater: T | ((prev: T) => T)) => {
		const next = typeof updater === 'function' ? (updater as (prev: T) => T)(entry.value) : updater;
		entry.value = next;
		writeStored(key, next);
		entry.listeners.forEach(listener => listener());
	}, [key, entry]);

	return [value, setValue] as const;
}
