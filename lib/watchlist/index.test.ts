import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
	useWatchlist,
	getWatchlist,
	isInWatchlist,
	addToWatchlist,
	removeFromWatchlist,
	replaceWatchlist,
	__resetWatchlistForTests,
	type WatchlistEntry,
} from './index';

const STORAGE_KEY = 'cineflux:watchlist';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

beforeEach(() => {
	// The hook stores its state in a module-level singleton (by design — see
	// watchlist.ts) so it can be shared across every call site. That same
	// singleton would leak state between tests without an explicit reset.
	__resetWatchlistForTests();
	window.localStorage.clear();
});

afterEach(() => {
	cleanup();
});

describe('watchlist', () => {
	it('starts empty when nothing is stored', () => {
		expect(getWatchlist()).toEqual([]);
		const { result } = renderHook(() => useWatchlist());
		expect(result.current.watchlist).toEqual([]);
	});

	it('addToWatchlist adds a new entry', () => {
		addToWatchlist(entry(1));
		expect(getWatchlist()).toEqual([entry(1)]);
	});

	it('addToWatchlist is a no-op when the same filmId is already present', () => {
		addToWatchlist(entry(1, { title: 'Original' }));
		addToWatchlist(entry(1, { title: 'Duplicate attempt' }));

		const watchlist = getWatchlist();
		expect(watchlist).toHaveLength(1);
		expect(watchlist[0].title).toBe('Original');
	});

	it('removeFromWatchlist removes a matching entry and leaves others', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		removeFromWatchlist(1);

		expect(getWatchlist().map(e => e.filmId)).toEqual([2]);
	});

	it('removeFromWatchlist is a no-op for a filmId that is not present', () => {
		addToWatchlist(entry(1));

		removeFromWatchlist(999);

		expect(getWatchlist().map(e => e.filmId)).toEqual([1]);
	});

	it('isInWatchlist reflects add/remove', () => {
		expect(isInWatchlist(1)).toBe(false);
		addToWatchlist(entry(1));
		expect(isInWatchlist(1)).toBe(true);
		removeFromWatchlist(1);
		expect(isInWatchlist(1)).toBe(false);
	});

	it('the hook’s bound isInWatchlist matches the module function and updates reactively', () => {
		const { result } = renderHook(() => useWatchlist());
		expect(result.current.isInWatchlist(1)).toBe(false);

		act(() => {
			result.current.addToWatchlist(entry(1));
		});

		expect(result.current.isInWatchlist(1)).toBe(true);
		expect(isInWatchlist(1)).toBe(true);
	});

	it('replaceWatchlist wholesale-overwrites the list', () => {
		addToWatchlist(entry(1));
		addToWatchlist(entry(2));

		replaceWatchlist([entry(3)]);

		expect(getWatchlist().map(e => e.filmId)).toEqual([3]);
	});

	it('hydrates from pre-existing localStorage content', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify([entry(5)]));

		expect(getWatchlist()).toEqual([entry(5)]);
	});

	it('degrades to an empty list when localStorage content is not valid JSON', () => {
		window.localStorage.setItem(STORAGE_KEY, 'not json');

		expect(getWatchlist()).toEqual([]);
	});

	it('degrades to an empty list when localStorage content is valid JSON but not an array', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ not: 'an array' }));

		expect(getWatchlist()).toEqual([]);
	});

	it('persists writes to localStorage', () => {
		addToWatchlist(entry(1));

		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
		expect(stored).toEqual([entry(1)]);
	});

	it('shares state across independent useWatchlist() instances', () => {
		const a = renderHook(() => useWatchlist());
		const b = renderHook(() => useWatchlist());

		act(() => {
			a.result.current.addToWatchlist(entry(1));
		});

		expect(b.result.current.watchlist.map(e => e.filmId)).toEqual([1]);
	});
});
