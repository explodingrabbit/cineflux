import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { createPersistedStore, createStore } from './createStore';
import { missingPreservedKeys, seedPreservedKeys } from './cache/test-keys';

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
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('quota exceeded');
		});
		const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

		store.set(3);

		expect(store.get()).toBe(3);
	});

	describe('when storage is full', () => {
		const seedFilmCaches = () => {
			window.localStorage.setItem('cineflux:film-paths:1', '{}');
			window.localStorage.setItem('cineflux:film-lineage:1', '{}');
			window.localStorage.setItem('cineflux:film-people:1', '{}');
			window.localStorage.setItem('cineflux:film-recommendations:1', '{}');
		};
		const filmCacheKeys = () => Object.keys(window.localStorage).filter(key => /^cineflux:film-(paths|lineage|people|recommendations):/.test(key));

		const failWrites = (count: number) => {
			const realSetItem = Storage.prototype.setItem;
			let failures = 0;
			return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
				if (key === 'k' && failures < count) {
					failures++;
					throw new Error('quota exceeded');
				}
				realSetItem.call(this, key, value);
			});
		};

		it('clears the film caches and saves on the retry', () => {
			seedFilmCaches();
			seedPreservedKeys();
			failWrites(1);
			const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

			store.set(3);

			expect(window.localStorage.getItem('k')).toBe('3');
			expect(filmCacheKeys()).toEqual([]);
			expect(missingPreservedKeys()).toEqual([]);
		});

		it('tries once more after clearing, then carries on in memory', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			seedFilmCaches();
			const setItem = failWrites(Infinity);
			const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

			expect(() => store.set(3)).not.toThrow();

			expect(store.get()).toBe(3);
			expect(setItem).toHaveBeenCalledTimes(2);
			expect(warn).toHaveBeenCalledWith(expect.stringContaining('k'));
		});

		it("doesn't retry when there are no film caches to clear", () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			const setItem = failWrites(Infinity);
			const store = createPersistedStore('k', { fallback: 0, isValid: isNumber });

			store.set(3);

			expect(store.get()).toBe(3);
			expect(setItem).toHaveBeenCalledTimes(1);
		});
	});
});
