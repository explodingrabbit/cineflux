'use client';

import { useSyncExternalStore } from 'react';

// State shared by components with no common ancestor to hold it. It lives at
// module level, so every component reading a store sees the same value, and
// tests reset it between cases.
export function createStore<T>(initial: T) {
	let value = initial;
	const listeners = new Set<() => void>();

	const get = () => value;

	const set = (next: T) => {
		if (Object.is(next, value)) return;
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
		listeners.clear();
	};

	return { get, set, subscribe, useValue, reset };
}
