import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
	useWatchlistPanel,
	openWatchlistPanel,
	closeWatchlistPanel,
	setWatchlistPanelView,
	__resetWatchlistPanelForTests,
} from './useWatchlistPanel';

beforeEach(() => {
	// Module-level singleton (by design — shared by every call site that
	// opens/renders the Watchlist dialog), so it needs an explicit reset
	// between tests, same convention as useWatchlist/useWatchlistMoodFilter.
	__resetWatchlistPanelForTests();
});

describe('useWatchlistPanel', () => {
	it('starts closed, in list view', () => {
		const { result } = renderHook(() => useWatchlistPanel());
		expect(result.current.isOpen).toBe(false);
		expect(result.current.view).toBe('list');
	});

	it('open() opens into list view by default and captures scrollY', () => {
		Object.defineProperty(window, 'scrollY', { value: 240, configurable: true });
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open();
		});

		expect(result.current.isOpen).toBe(true);
		expect(result.current.view).toBe('list');
		expect(result.current.scrollY).toBe(240);
	});

	it('open(view) opens straight into the given view', () => {
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open('filters');
		});

		expect(result.current.view).toBe('filters');
	});

	it('setView switches view without closing', () => {
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open('list');
		});
		act(() => {
			result.current.setView('filters');
		});

		expect(result.current.isOpen).toBe(true);
		expect(result.current.view).toBe('filters');
	});

	it('close() closes without resetting the view', () => {
		const { result } = renderHook(() => useWatchlistPanel());

		act(() => {
			result.current.open('filters');
		});
		act(() => {
			result.current.close();
		});

		expect(result.current.isOpen).toBe(false);
		expect(result.current.view).toBe('filters');
	});

	it('shares state across independent useWatchlistPanel() instances', () => {
		const a = renderHook(() => useWatchlistPanel());
		const b = renderHook(() => useWatchlistPanel());

		act(() => {
			openWatchlistPanel('filters');
		});

		expect(b.result.current.isOpen).toBe(true);
		expect(b.result.current.view).toBe('filters');

		act(() => {
			setWatchlistPanelView('list');
		});
		expect(a.result.current.view).toBe('list');

		act(() => {
			closeWatchlistPanel();
		});
		expect(a.result.current.isOpen).toBe(false);
	});
});
