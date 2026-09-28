import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useDebouncedValue } from './useDebouncedValue';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('useDebouncedValue', () => {
	it('returns the initial value immediately', () => {
		const { result } = renderHook(() => useDebouncedValue('a', 200));
		expect(result.current).toBe('a');
	});

	it('does not update until delayMs has elapsed', () => {
		const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 200), {
			initialProps: { value: 'a' },
		});

		rerender({ value: 'b' });
		expect(result.current).toBe('a');

		act(() => {
			vi.advanceTimersByTime(199);
		});
		expect(result.current).toBe('a');

		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(result.current).toBe('b');
	});

	it('restarts the delay on every change, settling only on the last value', () => {
		const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 200), {
			initialProps: { value: 'a' },
		});

		rerender({ value: 'ab' });
		act(() => {
			vi.advanceTimersByTime(100);
		});
		rerender({ value: 'abc' });
		act(() => {
			vi.advanceTimersByTime(100);
		});
		// Only 100ms since the most recent change — the timer restarted, so
		// this shouldn't have settled yet.
		expect(result.current).toBe('a');

		act(() => {
			vi.advanceTimersByTime(100);
		});
		expect(result.current).toBe('abc');
	});
});
