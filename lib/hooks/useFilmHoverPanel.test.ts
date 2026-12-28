import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useHoverPanelFilm } from './useFilmHoverPanel';

afterEach(cleanup);

const FILM = { anchorName: '--a', filmId: 7 };

describe('useHoverPanelFilm', () => {
	it('keeps a held-off card from reopening its panel until it\'s left', () => {
		const { result } = renderHook(() => useHoverPanelFilm());

		act(() => result.current.onHighlightChange(FILM));
		act(() => result.current.holdOff('--a'));
		expect(result.current.highlighted).toBeNull();

		act(() => result.current.onHighlightChange(FILM));
		expect(result.current.highlighted).toBeNull();

		act(() => result.current.onHighlightChange(null));
		act(() => result.current.onHighlightChange(FILM));
		expect(result.current.highlighted).toEqual(FILM);
	});

	it('still opens other cards\' panels while one is held off', () => {
		const { result } = renderHook(() => useHoverPanelFilm());
		const other = { anchorName: '--b', filmId: 8 };

		act(() => result.current.holdOff('--a'));
		act(() => result.current.onHighlightChange(other));

		expect(result.current.highlighted).toEqual(other);
	});
});
