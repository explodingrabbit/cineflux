import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { WatchlistEntry } from '@/lib/watchlist';
import { useGridWatchStatus } from './useGridWatchStatus';

afterEach(() => {
	cleanup();
});

const entry = (filmId: number): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
});

describe('useGridWatchStatus', () => {
	it('passes every change through to setWatchStatus', () => {
		const setWatchStatus = vi.fn();
		const buildEntry = () => entry(1);
		const { result } = renderHook(() => useGridWatchStatus(setWatchStatus));

		act(() => result.current.changeStatus(1, 'watched', buildEntry));

		expect(setWatchStatus).toHaveBeenCalledWith(1, 'watched', buildEntry);
	});

	it('changeEntryStatus passes the entry itself as the one to build', () => {
		const setWatchStatus = vi.fn();
		const { result } = renderHook(() => useGridWatchStatus(setWatchStatus));

		act(() => result.current.changeEntryStatus(entry(1), 'watched'));

		expect(setWatchStatus).toHaveBeenCalledWith(1, 'watched', expect.any(Function));
		expect(setWatchStatus.mock.calls[0][2]()).toEqual(entry(1));
		expect(result.current.pendingWatchedIds.has(1)).toBe(true);
	});

	it('keeps a film marked watched pending', () => {
		const { result } = renderHook(() => useGridWatchStatus(vi.fn()));

		act(() => result.current.changeStatus(1, 'watched', () => entry(1)));

		expect(result.current.pendingWatchedIds.has(1)).toBe(true);
	});

	it('drops a pending film once it is un-watched or removed', () => {
		const { result } = renderHook(() => useGridWatchStatus(vi.fn()));

		act(() => {
			result.current.changeStatus(1, 'watched', () => entry(1));
			result.current.changeStatus(2, 'watched', () => entry(2));
		});
		act(() => {
			result.current.changeStatus(1, 'toWatch', () => entry(1));
			result.current.changeStatus(2, undefined, () => entry(2));
		});

		expect(result.current.pendingWatchedIds.size).toBe(0);
	});

	it('resetPending clears every pending id', () => {
		const { result } = renderHook(() => useGridWatchStatus(vi.fn()));

		act(() => {
			result.current.changeStatus(1, 'watched', () => entry(1));
			result.current.changeStatus(2, 'watched', () => entry(2));
		});
		act(() => result.current.resetPending());

		expect(result.current.pendingWatchedIds.size).toBe(0);
	});

	it('resetPending with nothing pending does not re-render', () => {
		let renders = 0;
		const { result } = renderHook(() => {
			renders++;
			return useGridWatchStatus(vi.fn());
		});
		const before = renders;

		act(() => result.current.resetPending());

		expect(renders).toBe(before);
	});

	it('resetPending still clears a pending id', () => {
		const { result } = renderHook(() => useGridWatchStatus(vi.fn()));

		act(() => result.current.changeStatus(1, 'watched', () => entry(1)));
		act(() => result.current.resetPending());

		expect(result.current.pendingWatchedIds.has(1)).toBe(false);
	});

	it('keeps visitWatchedIds through resetPending, but drops a film un-watched or removed', () => {
		const { result } = renderHook(() => useGridWatchStatus(vi.fn()));

		act(() => {
			result.current.changeStatus(1, 'watched', () => entry(1));
			result.current.changeStatus(2, 'watched', () => entry(2));
			result.current.changeStatus(3, 'watched', () => entry(3));
		});
		act(() => result.current.resetPending());
		act(() => {
			result.current.changeStatus(1, 'toWatch', () => entry(1));
			result.current.changeStatus(2, undefined, () => entry(2));
		});

		expect([...result.current.visitWatchedIds]).toEqual([3]);
	});
});
