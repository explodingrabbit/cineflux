'use client';

import { useSyncExternalStore } from 'react';

// State shared by components with no common ancestor to hold it. It lives at
// module level, so every component reading a store sees the same value, and
// tests reset it between cases.
//
// `load`, when given, supplies the real starting value on the first read in
// the browser; until then (and on the server) the store holds `initial`.
export function createStore<T>(initial: T, load?: () => T) {
	let value = initial;
	let isLoaded = !load;
	const listeners = new Set<() => void>();

	const get = () => {
		if (!isLoaded && typeof window !== 'undefined') {
			value = load!();
			isLoaded = true;
		}
		return value;
	};

	const set = (next: T) => {
		if (Object.is(next, get())) return;
		value = next;
		listeners.forEach(listener => listener());
	};

	const subscribe = (listener: () => void) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	};

	// The server, and hydration, always see the initial value.
	const getServerValue = () => initial;
	const useValue = () => useSyncExternalStore(subscribe, get, getServerValue);

	const reset = () => {
		value = initial;
		isLoaded = !load;
		listeners.clear();
	};

	return { get, set, subscribe, useValue, reset };
}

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

// A store mirrored to localStorage under `key`. A stored value that fails
// `isValid` (e.g. from an earlier version of its shape) is ignored in favour
// of `fallback`.
export function createPersistedStore<T>(key: string, { fallback, isValid }: { fallback: T; isValid: (value: unknown) => boolean }) {
	const store = createStore(fallback, () => readStored(key, fallback, isValid));

	const set = (next: T) => {
		store.set(next);
		writeStored(key, next);
	};

	return { ...store, set };
}
