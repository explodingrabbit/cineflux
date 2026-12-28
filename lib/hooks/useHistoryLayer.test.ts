import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { __resetHistoryLayersForTests, hasOpenHistoryLayer, useHistoryLayer, useHistoryLayers } from './useHistoryLayer';

const popTo = (entryState: unknown) => window.dispatchEvent(new PopStateEvent('popstate', { state: entryState }));

let go: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	vi.useFakeTimers();
	window.history.replaceState(null, '');
	__resetHistoryLayersForTests();
	go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const renderLayers = () => renderHook(() => useHistoryLayers());

const renderLayer = (initial: { isOpen: boolean; hasEntry?: boolean }) => {
	const onBack = vi.fn();
	const hook = renderHook(
		({ isOpen, hasEntry }) => useHistoryLayer(isOpen, onBack, hasEntry),
		{ initialProps: { isOpen: initial.isOpen, hasEntry: initial.hasEntry ?? true } }
	);
	return { ...hook, onBack };
};

describe('useHistoryLayer', () => {
	it('pushes an entry marked with its depth when it opens', () => {
		renderLayers();
		const { result } = renderLayer({ isOpen: true });

		expect(window.history.state).toMatchObject({ cinefluxLayer: 1 });
		expect(result.current.replace).toBe(true);
		expect(hasOpenHistoryLayer()).toBe(true);
	});

	it('pushes nothing without an entry', () => {
		renderLayers();
		const push = vi.spyOn(window.history, 'pushState');
		const { result } = renderLayer({ isOpen: true, hasEntry: false });

		expect(push).not.toHaveBeenCalled();
		expect(result.current.replace).toBe(false);
	});

	it('marks a layer opened over another one deeper', () => {
		renderLayers();
		renderLayer({ isOpen: true });
		renderLayer({ isOpen: true });

		expect(window.history.state).toMatchObject({ cinefluxLayer: 2 });
	});

	it('steps back off its entry when closed another way', () => {
		renderLayers();
		const { rerender, onBack } = renderLayer({ isOpen: true });

		rerender({ isOpen: false, hasEntry: true });
		act(() => vi.runAllTimers());

		expect(go).toHaveBeenCalledExactlyOnceWith(-1);
		expect(onBack).not.toHaveBeenCalled();
		expect(hasOpenHistoryLayer()).toBe(false);
	});

	it('steps back over the layers opened over it when it unmounts', () => {
		renderLayers();
		const lower = renderLayer({ isOpen: true });
		const upper = renderLayer({ isOpen: true });

		lower.unmount();
		upper.unmount();
		act(() => vi.runAllTimers());

		expect(go).toHaveBeenCalledExactlyOnceWith(-2);
	});

	it('doesn\'t step back when remounted straight away', () => {
		renderLayers();
		const push = vi.spyOn(window.history, 'pushState');
		const { rerender } = renderLayer({ isOpen: true });

		rerender({ isOpen: false, hasEntry: true });
		rerender({ isOpen: true, hasEntry: true });
		act(() => vi.runAllTimers());

		expect(go).not.toHaveBeenCalled();
		expect(push).toHaveBeenCalledOnce();
	});

	it('closes only the top layer on Back, without stepping back again', () => {
		renderLayers();
		const lower = renderLayer({ isOpen: true });
		const upper = renderLayer({ isOpen: true });

		act(() => popTo({ cinefluxLayer: 1 }));

		expect(upper.onBack).toHaveBeenCalledOnce();
		expect(lower.onBack).not.toHaveBeenCalled();

		upper.rerender({ isOpen: false, hasEntry: true });
		act(() => vi.runAllTimers());
		expect(go).not.toHaveBeenCalled();
	});

	it('closes every layer when Back lands below them all', () => {
		renderLayers();
		const lower = renderLayer({ isOpen: true });
		const upper = renderLayer({ isOpen: true });

		act(() => popTo(null));

		expect(lower.onBack).toHaveBeenCalledOnce();
		expect(upper.onBack).toHaveBeenCalledOnce();
		expect(hasOpenHistoryLayer()).toBe(false);
	});

	it('steps back off an entry Forward lands on, since its layer is gone', () => {
		renderLayers();

		act(() => popTo({ cinefluxLayer: 2 }));

		expect(go).toHaveBeenCalledExactlyOnceWith(-2);
	});

	it('steps back off a layer\'s entry after a reload', () => {
		window.history.replaceState({ cinefluxLayer: 2 }, '');
		renderLayers();

		expect(go).toHaveBeenCalledExactlyOnceWith(-2);
	});

	it('leaves the entry to a link after release', () => {
		renderLayers();
		const { result, unmount } = renderLayer({ isOpen: true });

		act(() => result.current.release());
		unmount();
		act(() => vi.runAllTimers());

		expect(go).not.toHaveBeenCalled();
		expect(hasOpenHistoryLayer()).toBe(false);
	});
});
