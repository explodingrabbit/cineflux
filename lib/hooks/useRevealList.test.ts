import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useRevealList } from './useRevealList';

type Item = { id: number };
const items: Item[] = Array.from({ length: 10 }, (_, i) => ({ id: i }));
const isSelected = (ids: number[]) => (item: Item) => ids.includes(item.id);

describe('useRevealList', () => {
	it('caps to visibleCount by default, with the rest counted as hidden', () => {
		const { result } = renderHook(() => useRevealList(items, isSelected([]), 8));

		expect(result.current.visible).toEqual(items.slice(0, 8));
		expect(result.current.hiddenCount).toBe(2);
	});

	it('reveal shows every item and zeroes hiddenCount', () => {
		const { result } = renderHook(() => useRevealList(items, isSelected([]), 8));

		act(() => {
			result.current.reveal();
		});

		expect(result.current.visible).toEqual(items);
		expect(result.current.hiddenCount).toBe(0);
	});

	it('starts already expanded when a selected item would otherwise be hidden', () => {
		const { result } = renderHook(() => useRevealList(items, isSelected([9]), 8));

		expect(result.current.visible).toEqual(items);
		expect(result.current.hiddenCount).toBe(0);
	});

	it('starts collapsed when every selected item already fits within visibleCount', () => {
		const { result } = renderHook(() => useRevealList(items, isSelected([0, 1]), 8));

		expect(result.current.visible).toEqual(items.slice(0, 8));
		expect(result.current.hiddenCount).toBe(2);
	});

	it('reports no hidden items when the list already fits', () => {
		const short = items.slice(0, 5);
		const { result } = renderHook(() => useRevealList(short, isSelected([]), 8));

		expect(result.current.visible).toEqual(short);
		expect(result.current.hiddenCount).toBe(0);
	});

	describe('with a step', () => {
		it('reveals exactly step more items per call, rather than everything at once', () => {
			const { result } = renderHook(() => useRevealList(items, isSelected([]), 4, 4));

			act(() => {
				result.current.reveal();
			});

			expect(result.current.visible).toEqual(items.slice(0, 8));
			expect(result.current.hiddenCount).toBe(2);
		});

		it('clamps the final page at items.length instead of overshooting', () => {
			const { result } = renderHook(() => useRevealList(items, isSelected([]), 4, 4));

			act(() => {
				result.current.reveal(); // 4 -> 8
			});
			act(() => {
				result.current.reveal(); // 8 -> 10 (clamped, not 12)
			});

			expect(result.current.visible).toEqual(items);
			expect(result.current.hiddenCount).toBe(0);
		});

		it('a further reveal() past full is a no-op', () => {
			const { result } = renderHook(() => useRevealList(items, isSelected([]), 4, 4));

			act(() => { result.current.reveal(); });
			act(() => { result.current.reveal(); });
			act(() => { result.current.reveal(); });

			expect(result.current.visible).toEqual(items);
			expect(result.current.hiddenCount).toBe(0);
		});
	});
});
