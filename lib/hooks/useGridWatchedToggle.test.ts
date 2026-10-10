import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { WatchlistEntry } from '@/lib/watchlist';
import { useGridWatchedToggle } from './useGridWatchedToggle';

afterEach(() => {
	cleanup();
});

const entry = (filmId: number, watchedAt?: string): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	watchedAt,
});

describe('useGridWatchedToggle', () => {
	it('marks an unwatched film watched and keeps it pending', () => {
		const markWatched = vi.fn();
		const { result } = renderHook(() => useGridWatchedToggle([entry(1)], markWatched, vi.fn()));

		act(() => result.current.handleToggleWatched(1));

		expect(markWatched).toHaveBeenCalledWith(1);
		expect(result.current.pendingWatchedIds.has(1)).toBe(true);
	});

	it('un-watching a pending film drops it from pending', () => {
		const markUnwatched = vi.fn();
		const { result, rerender } = renderHook(
			({ watchlist }) => useGridWatchedToggle(watchlist, vi.fn(), markUnwatched),
			{ initialProps: { watchlist: [entry(1)] } }
		);

		act(() => result.current.handleToggleWatched(1));
		rerender({ watchlist: [entry(1, '2026-01-02T00:00:00.000Z')] });
		act(() => result.current.handleToggleWatched(1));

		expect(markUnwatched).toHaveBeenCalledWith(1);
		expect(result.current.pendingWatchedIds.has(1)).toBe(false);
	});

	it('resetPending clears every pending id', () => {
		const { result } = renderHook(() => useGridWatchedToggle([entry(1), entry(2)], vi.fn(), vi.fn()));

		act(() => {
			result.current.handleToggleWatched(1);
			result.current.handleToggleWatched(2);
		});
		act(() => result.current.resetPending());

		expect(result.current.pendingWatchedIds.size).toBe(0);
	});
});
