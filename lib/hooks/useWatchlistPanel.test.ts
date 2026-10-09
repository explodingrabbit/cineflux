import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
	useWatchlistPanel,
	openWatchlistPanel,
	closeWatchlistPanel,
	__resetWatchlistPanelForTests,
} from './useWatchlistPanel';

beforeEach(() => {
	// Module-level singleton (by design — shared by every call site that
	// opens/renders the Watchlist dialog), so it needs an explicit reset
	// between tests, same convention as useWatchlist.
	__resetWatchlistPanelForTests();
});

describe('useWatchlistPanel', () => {
	it('starts closed', () => {
		const { result } = renderHook(() => useWatchlistPanel());
		expect(result.current.isOpen).toBe(false);
	});

	it('open() opens and captures scrollY', () => {
		Object.defineProperty(window, 'scrollY', { value: 240, configurable: true });
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open();
		});

		expect(result.current.isOpen).toBe(true);
		expect(result.current.scrollY).toBe(240);
	});

	it('close() closes', () => {
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open();
		});
		act(() => {
			result.current.close();
		});

		expect(result.current.isOpen).toBe(false);
	});

	it('shares state across independent useWatchlistPanel() instances', () => {
		const a = renderHook(() => useWatchlistPanel());
		const b = renderHook(() => useWatchlistPanel());

		act(() => {
			openWatchlistPanel();
		});

		expect(b.result.current.isOpen).toBe(true);

		act(() => {
			closeWatchlistPanel();
		});
		expect(a.result.current.isOpen).toBe(false);
	});
});
