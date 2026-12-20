import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
	useHeaderSheet,
	openHeaderSheet,
	closeHeaderSheet,
	toggleHeaderSheet,
	useHeaderSheetHistory,
	useHeaderSheetLink,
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

		expect(result.current).toEqual({ open: 'search', scrollY: 240, searchQuery: 'alien', historyEntry: false });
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

describe('useHeaderSheet history on a phone', () => {
	const desktopMatchMedia = window.matchMedia;
	let pushState: ReturnType<typeof vi.spyOn>;
	let back: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		window.matchMedia = (query: string) => ({ ...desktopMatchMedia(query), matches: true });
		pushState = vi.spyOn(window.history, 'pushState');
		back = vi.spyOn(window.history, 'back').mockImplementation(() => {
			window.dispatchEvent(new PopStateEvent('popstate'));
		});
	});

	afterEach(() => {
		window.matchMedia = desktopMatchMedia;
		vi.restoreAllMocks();
	});

	const renderSheet = () => renderHook(() => {
		useHeaderSheetHistory();
		return useHeaderSheet();
	});

	it('pushes one entry for a sheet, and none for switching to the other', () => {
		const { result } = renderSheet();

		act(() => openHeaderSheet('search'));
		act(() => openHeaderSheet('watchlist'));

		expect(pushState).toHaveBeenCalledOnce();
		expect(result.current.historyEntry).toBe(true);
	});

	it('closes the open sheet when Back pops its entry, without popping again', () => {
		const { result } = renderSheet();

		act(() => openHeaderSheet('search'));
		act(() => openHeaderSheet('watchlist'));
		act(() => window.dispatchEvent(new PopStateEvent('popstate')));

		expect(result.current.open).toBeNull();
		expect(back).not.toHaveBeenCalled();
	});

	it('pops its own entry when closed from the sheet, and stays closed', () => {
		const { result } = renderSheet();

		act(() => openHeaderSheet('watchlist'));
		act(() => closeHeaderSheet('watchlist'));

		expect(back).toHaveBeenCalledOnce();
		expect(result.current.open).toBeNull();
	});

	it('still closes the next sheet on Back after one closed from the sheet', () => {
		const { result } = renderSheet();

		act(() => openHeaderSheet('watchlist'));
		act(() => closeHeaderSheet('watchlist'));
		act(() => openHeaderSheet('search'));
		act(() => window.dispatchEvent(new PopStateEvent('popstate')));

		expect(result.current.open).toBeNull();
	});

	it('pushes nothing for a sheet opened by a link', () => {
		const { result } = renderSheet();

		act(() => openHeaderSheet('search', 'alien', { fromLink: true }));
		act(() => closeHeaderSheet('search'));

		expect(pushState).not.toHaveBeenCalled();
		expect(back).not.toHaveBeenCalled();
		expect(result.current.open).toBeNull();
	});

	it('has a link from the sheet replace its entry, closing without popping it', () => {
		const sheet = renderSheet();
		const link = renderHook(() => useHeaderSheetLink());

		act(() => openHeaderSheet('search'));
		expect(link.result.current.replace).toBe(true);

		act(() => link.result.current.onClick());
		expect(sheet.result.current.open).toBeNull();
		expect(back).not.toHaveBeenCalled();
		expect(link.result.current.replace).toBe(false);
	});
});

describe('useHeaderSheet history on desktop', () => {
	it('pushes no entry', () => {
		const pushState = vi.spyOn(window.history, 'pushState');
		const { result } = renderHook(() => useHeaderSheet());

		act(() => openHeaderSheet('search'));

		expect(pushState).not.toHaveBeenCalled();
		expect(result.current.historyEntry).toBe(false);
		vi.restoreAllMocks();
	});
});
