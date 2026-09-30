import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { usePendingWatched } from './usePendingWatched';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('usePendingWatched', () => {
	it('marks a film watched immediately and tracks it as pending', () => {
		const markWatched = vi.fn();
		const markUnwatched = vi.fn();
		const pendingFocusRestore = { current: false };
		const { result } = renderHook(() => usePendingWatched(markWatched, markUnwatched, pendingFocusRestore));

		act(() => result.current.markWatched(1));

		expect(markWatched).toHaveBeenCalledWith(1);
		expect(result.current.pendingWatchedIds.has(1)).toBe(true);
		expect(result.current.justMarkedFilmId.current).toBe(1);
	});

	it('drops the pending flag and asks for focus restore once the undo window elapses', () => {
		const pendingFocusRestore = { current: false };
		const { result } = renderHook(() => usePendingWatched(vi.fn(), vi.fn(), pendingFocusRestore));

		act(() => result.current.markWatched(1));
		expect(result.current.pendingWatchedIds.has(1)).toBe(true);

		act(() => vi.advanceTimersByTime(4000));

		expect(result.current.pendingWatchedIds.has(1)).toBe(false);
		expect(pendingFocusRestore.current).toBe(true);
	});

	it('undoing before the window elapses reverts it and cancels the pending timer', () => {
		const markUnwatched = vi.fn();
		const pendingFocusRestore = { current: false };
		const { result } = renderHook(() => usePendingWatched(vi.fn(), markUnwatched, pendingFocusRestore));

		act(() => result.current.markWatched(1));
		act(() => result.current.undoWatched(1));

		expect(markUnwatched).toHaveBeenCalledWith(1);
		expect(result.current.pendingWatchedIds.has(1)).toBe(false);
		expect(result.current.justUndoneFilmId.current).toBe(1);

		// The timer that would have flipped this on at 4000ms must have been
		// cancelled by the undo above, not just raced past.
		act(() => vi.advanceTimersByTime(4000));
		expect(pendingFocusRestore.current).toBe(false);
	});

	it('clears any outstanding timers on unmount', () => {
		const pendingFocusRestore = { current: false };
		const { result, unmount } = renderHook(() => usePendingWatched(vi.fn(), vi.fn(), pendingFocusRestore));

		act(() => result.current.markWatched(1));
		expect(vi.getTimerCount()).toBe(1);

		unmount();
		expect(vi.getTimerCount()).toBe(0);
	});
});
