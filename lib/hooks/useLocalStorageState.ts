'use client';

import { useCallback } from 'react';
import { createPersistedStore } from '@/lib/createStore';

type PersistedStore<T> = ReturnType<typeof createPersistedStore<T>>;

// One store per key, so every component reading a key shares its value.
const registry = new Map<string, PersistedStore<unknown>>();

const storeFor = <T,>(key: string, initialValue: T, isValid: (value: unknown) => boolean): PersistedStore<T> => {
	let store = registry.get(key) as PersistedStore<T> | undefined;
	if (!store) {
		store = createPersistedStore(key, { fallback: initialValue, isValid });
		registry.set(key, store as PersistedStore<unknown>);
	}
	return store;
};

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
 * SSR-safe: the server and hydration render see `initialValue`, and the
 * stored value is picked up right after mounting, without a hydration
 * mismatch warning.
 *
 * `isValid` guards against a stale or malformed stored value (e.g. from an
 * earlier version of this state's shape) — it's checked before the parsed
 * value is trusted, falling back to `initialValue` otherwise. Defaults to
 * accepting anything. The first caller for a key sets both.
 */
export function useLocalStorageState<T>(
	key: string,
	initialValue: T,
	isValid: (value: unknown) => boolean = () => true
) {
	const store = storeFor(key, initialValue, isValid);
	const value = store.useValue();

	const setValue = useCallback((updater: T | ((prev: T) => T)) => {
		const next = typeof updater === 'function' ? (updater as (prev: T) => T)(store.get()) : updater;
		store.set(next);
	}, [store]);

	return [value, setValue] as const;
}
