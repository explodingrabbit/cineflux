import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { createPersistedStore, createStore } from './createStore';

afterEach(() => {
	cleanup();
	window.localStorage.clear();
	vi.restoreAllMocks();
});

describe('createStore', () => {
	it('notifies subscribers when the value changes', () => {
		const store = createStore(1);
		const listener = vi.fn();
		store.subscribe(listener);

		store.set(2);

		expect(store.get()).toBe(2);
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('does not notify when set to the same value', () => {
		const store = createStore('a');
		const listener = vi.fn();
		store.subscribe(listener);

		store.set('a');

		expect(listener).not.toHaveBeenCalled();
	});

	it('stops notifying a listener once it unsubscribes', () => {
		const store = createStore(1);
		const listener = vi.fn();
		const unsubscribe = store.subscribe(listener);

		unsubscribe();
		store.set(2);

		expect(listener).not.toHaveBeenCalled();
	});

	it('re-renders a component using the value when it changes', () => {
		const store = createStore(1);
		const { result } = renderHook(() => store.useValue());

		act(() => store.set(2));

		expect(result.current).toBe(2);
	});

	it('reset restores the initial value and drops subscribers', () => {
		const store = createStore(1);
		const listener = vi.fn();
		store.subscribe(listener);
		store.set(2);
		listener.mockClear();

		store.reset();
		store.set(3);

		expect(store.get()).toBe(3);
		expect(listener).not.toHaveBeenCalled();
	});
});

describe('createPersistedStore', () => {
	const isNumber = (value: unknown) => typeof value === 'number';

	it('reads the stored value on first use', () => {
		window.localStorage.setItem('k', JSON.stringify(5));

		expect(createPersistedStore('k', { fallback: 0, isValid: isNumber }).get()).toBe(5);
	});

	it('falls back when nothing valid is stored', () => {
		window.localStorage.setItem('bad', JSON.stringify('five'));
		window.localStorage.setItem('broken', 'not json{');

		expect(createPersistedStore('missing', { fallback: 0, isValid: isNumber }).get()).toBe(0);
		expect(createPersistedStore('bad', { fallback: 0, isValid: isNumber }).get()).toBe(0);
		expect(createPersistedStore('broken', { fallback: 0, isValid: isNumber }).get()).toBe(0);
	});

	it('writes each change to storage', () => {
		const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

		store.set(3);

		expect(window.localStorage.getItem('k')).toBe('3');
	});

	it('keeps working in memory when storage refuses a write', () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('quota exceeded');
		});
		const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

		store.set(3);

		expect(store.get()).toBe(3);
	});
});
