import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { WatchlistEntry } from './index';
import {
	markSessionAdded,
	unmarkSessionAdded,
	useWithoutSessionAdded,
	withoutSessionAdded,
	__resetSessionAddedForTests,
} from './session-added';

const film = (filmId: number): WatchlistEntry => ({ filmId, title: `Film ${filmId}`, year: null, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' });
const watchlist = [film(1), film(2), film(3)];

afterEach(() => {
	cleanup();
	__resetSessionAddedForTests();
});

describe('withoutSessionAdded', () => {
	it('returns the same array when nothing was added', () => {
		expect(withoutSessionAdded(watchlist, new Set())).toBe(watchlist);
	});

	it('drops the added films', () => {
		expect(withoutSessionAdded(watchlist, new Set([2])).map(e => e.filmId)).toEqual([1, 3]);
	});
});

describe('useWithoutSessionAdded', () => {
	it('follows marks and unmarks', () => {
		const { result } = renderHook(() => useWithoutSessionAdded(watchlist));
		expect(result.current).toBe(watchlist);

		act(() => markSessionAdded(3));
		expect(result.current.map(e => e.filmId)).toEqual([1, 2]);

		act(() => unmarkSessionAdded(3));
		expect(result.current).toBe(watchlist);
	});
});
