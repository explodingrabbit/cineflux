import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { MouseEvent } from 'react';
import { preloadFilmDetails } from './useFilmDetails';
import { previewLinkProps, useFilmPreview } from './useFilmPreview';

vi.mock('./useFilmDetails', () => ({ preloadFilmDetails: vi.fn(() => Promise.resolve()) }));

type ClickInit = Partial<{ button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }>;

const link = document.createElement('a');
link.href = '/film/7-film';

const click = (init: ClickInit = {}) => {
	const event = {
		button: 0,
		metaKey: false,
		ctrlKey: false,
		shiftKey: false,
		altKey: false,
		defaultPrevented: false,
		currentTarget: link,
		...init,
		preventDefault: vi.fn(),
	};
	return event as unknown as MouseEvent<HTMLAnchorElement> & { preventDefault: ReturnType<typeof vi.fn> };
};

describe('previewLinkProps', () => {
	it('opens the preview from the link in place of following it on a plain click', () => {
		const open = vi.fn();
		const event = click();

		previewLinkProps(7, open).onClick(event);

		expect(open).toHaveBeenCalledExactlyOnceWith(link);
		expect(event.preventDefault).toHaveBeenCalledOnce();
	});

	it.each([
		['Cmd', { metaKey: true }],
		['Ctrl', { ctrlKey: true }],
		['Shift', { shiftKey: true }],
		['Alt', { altKey: true }],
		['middle button', { button: 1 }],
	])('leaves a %s click to the link', (_, init) => {
		const open = vi.fn();
		const event = click(init);

		previewLinkProps(7, open).onClick(event);

		expect(open).not.toHaveBeenCalled();
		expect(event.preventDefault).not.toHaveBeenCalled();
	});
});

describe('previewLinkProps press', () => {
	it('starts loading the film\'s details on a primary press', () => {
		const { onPointerDown } = previewLinkProps(7, vi.fn());

		onPointerDown({ button: 0 } as Parameters<typeof onPointerDown>[0]);
		onPointerDown({ button: 2 } as Parameters<typeof onPointerDown>[0]);

		expect(preloadFilmDetails).toHaveBeenCalledExactlyOnceWith('7');
	});
});

describe('useFilmPreview', () => {
	const desktopMatchMedia = window.matchMedia;
	let matching: string[];
	let anchorSupport: boolean;

	beforeEach(() => {
		matching = ['(hover: hover) and (pointer: fine)'];
		anchorSupport = true;
		window.matchMedia = (query: string) => ({ ...desktopMatchMedia(query), matches: matching.includes(query) });
		vi.stubGlobal('CSS', { supports: () => anchorSupport });
		document.body.append(link);
	});

	afterEach(() => {
		cleanup();
		window.matchMedia = desktopMatchMedia;
		vi.unstubAllGlobals();
		link.remove();
	});

	it('opens the panel for a mouse on a wide screen', () => {
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));

		expect(result.current.preview).toMatchObject({ filmId: 7, mode: 'panel', anchorName: '--a', link });
	});

	it.each([
		['a phone width', () => matching.push('(max-width: 768px)')],
		['no fine pointer', () => { matching = []; }],
		['no anchor positioning', () => { anchorSupport = false; }],
	])('opens the sheet with %s', (_, setUp) => {
		setUp();
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));

		expect(result.current.preview?.mode).toBe('sheet');
	});

	it('closes the panel when its own card is opened again, and moves it for another card', () => {
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.open(8, '--b', link));
		expect(result.current.preview?.filmId).toBe(8);

		act(() => result.current.open(8, '--b', link));
		expect(result.current.preview).toBeNull();
	});

	it('hands focus back to the card without reopening its hover panel', () => {
		const holdOff = vi.fn();
		const { result } = renderHook(() => useFilmPreview(holdOff));

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.close(true));

		expect(document.activeElement).toBe(link);
		expect(holdOff).toHaveBeenCalledExactlyOnceWith('--a');
		expect(result.current.preview).toBeNull();
	});

	it('keeps a closed panel as closing until it reports it has closed', () => {
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.close());
		expect(result.current.preview).toBeNull();
		expect(result.current.shown).toMatchObject({ filmId: 7, anchorName: '--a' });
		expect(result.current.isClosing).toBe(true);

		act(() => result.current.closed());
		expect(result.current.shown).toBeNull();
		expect(result.current.isClosing).toBe(false);
	});

	it('keeps a panel closed from its own card as closing too', () => {
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.open(7, '--a', link));

		expect(result.current.shown?.filmId).toBe(7);
		expect(result.current.isClosing).toBe(true);
	});

	it('drops a closing panel when another preview opens', () => {
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.close());
		act(() => result.current.open(8, '--b', link));

		expect(result.current.shown?.filmId).toBe(8);
		expect(result.current.isClosing).toBe(false);
	});

	it('doesn\'t keep a sheet as closing, which has closed by the time it reports it', () => {
		matching.push('(max-width: 768px)');
		const { result } = renderHook(() => useFilmPreview());

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.close());

		expect(result.current.shown).toBeNull();
	});

	it('leaves focus alone on a close that doesn\'t return it', () => {
		const holdOff = vi.fn();
		const { result } = renderHook(() => useFilmPreview(holdOff));
		(document.activeElement as HTMLElement | null)?.blur();

		act(() => result.current.open(7, '--a', link));
		act(() => result.current.close());

		expect(document.activeElement).not.toBe(link);
		expect(holdOff).not.toHaveBeenCalled();
	});
});
