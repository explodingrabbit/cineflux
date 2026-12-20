import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
	useHeaderSheet,
	openHeaderSheet,
	closeHeaderSheet,
	toggleHeaderSheet,
	__resetHeaderSheetForTests,
} from './useHeaderSheet';

const setScrollY = (value: number) => Object.defineProperty(window, 'scrollY', { value, configurable: true });

beforeEach(() => {
	__resetHeaderSheetForTests();
	setScrollY(0);
});

describe('useHeaderSheet', () => {
	it('starts closed', () => {
		const { result } = renderHook(() => useHeaderSheet());
		expect(result.current.open).toBeNull();
	});

	it('opening captures scrollY and the search query', () => {
		setScrollY(240);
		const { result } = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('search', 'alien'));

		expect(result.current).toEqual({ open: 'search', scrollY: 240, searchQuery: 'alien' });
	});

	it('switching sheets keeps the first scroll position', () => {
		setScrollY(240);
		const { result } = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('search'));
		setScrollY(0);
		act(() => openHeaderSheet('watchlist'));

		expect(result.current.open).toBe('watchlist');
		expect(result.current.scrollY).toBe(240);
	});

	it('closing a sheet that isn\'t open does nothing', () => {
		const { result } = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('watchlist'));
		act(() => closeHeaderSheet('search'));

		expect(result.current.open).toBe('watchlist');
	});

	it('closing clears the search query', () => {
		const { result } = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('search', 'alien'));
		act(() => closeHeaderSheet('search'));

		expect(result.current.open).toBeNull();
		expect(result.current.searchQuery).toBe('');
	});

	it('toggling opens a closed sheet, closes an open one and switches from the other', () => {
		const { result } = renderHook(() => useHeaderSheet());

		act(() => toggleHeaderSheet('search'));
		expect(result.current.open).toBe('search');

		act(() => toggleHeaderSheet('watchlist'));
		expect(result.current.open).toBe('watchlist');

		act(() => toggleHeaderSheet('watchlist'));
		expect(result.current.open).toBeNull();
	});

	it('shares state across independent useHeaderSheet() instances', () => {
		const a = renderHook(() => useHeaderSheet());
		const b = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('watchlist'));
		expect(b.result.current.open).toBe('watchlist');

		act(() => closeHeaderSheet('watchlist'));
		expect(a.result.current.open).toBeNull();
	});
});
