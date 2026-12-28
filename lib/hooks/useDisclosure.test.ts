import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDisclosure } from './useDisclosure';

const shown = (state: ReturnType<typeof useDisclosure>) => ({ isOpen: state.isOpen, isClosing: state.isClosing, isShown: state.isShown });

describe('useDisclosure', () => {
	it('stays shown as it closes, until it reports it has closed', () => {
		const { result } = renderHook(() => useDisclosure());

		act(() => result.current.open());
		expect(shown(result.current)).toEqual({ isOpen: true, isClosing: false, isShown: true });

		act(() => result.current.close());
		expect(shown(result.current)).toEqual({ isOpen: false, isClosing: true, isShown: true });

		act(() => result.current.closed());
		expect(shown(result.current)).toEqual({ isOpen: false, isClosing: false, isShown: false });
	});

	it('turns around when opened as it closes', () => {
		const { result } = renderHook(() => useDisclosure());

		act(() => result.current.open());
		act(() => result.current.close());
		act(() => result.current.open());

		expect(shown(result.current)).toEqual({ isOpen: true, isClosing: false, isShown: true });
	});

	it('toggles between opening and starting to close', () => {
		const { result } = renderHook(() => useDisclosure());

		act(() => result.current.toggle());
		expect(shown(result.current)).toEqual({ isOpen: true, isClosing: false, isShown: true });

		act(() => result.current.toggle());
		expect(shown(result.current)).toEqual({ isOpen: false, isClosing: true, isShown: true });
	});

	it('closes at once, skipping the closing', () => {
		const { result } = renderHook(() => useDisclosure());

		act(() => result.current.open());
		act(() => result.current.closeAtOnce());

		expect(result.current.isShown).toBe(false);
	});
});
