import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useHistoryEntryState } from './useHistoryEntryState';

const isString = (value: unknown): value is string => typeof value === 'string';
const renderState = () => renderHook(() => useHistoryEntryState('k', 'default', isString));

beforeEach(() => {
	window.history.replaceState(null, '');
});

afterEach(() => {
	cleanup();
});

describe('useHistoryEntryState', () => {
	it('starts at the initial value when the entry has none', () => {
		expect(renderState().result.current[0]).toBe('default');
	});

	it('picks its value up again on the same entry', () => {
		const { result, unmount } = renderState();
		act(() => result.current[1]('next'));
		expect(result.current[0]).toBe('next');
		unmount();

		expect(renderState().result.current[0]).toBe('next');
	});

	it('starts afresh on a new entry', () => {
		const { result, unmount } = renderState();
		act(() => result.current[1]('next'));
		unmount();
		window.history.pushState(null, '');

		expect(renderState().result.current[0]).toBe('default');
	});

	it("keeps the entry's other state", () => {
		window.history.replaceState({ other: 1 }, '');
		const { result } = renderState();
		act(() => result.current[1]('next'));

		expect(window.history.state).toEqual({ other: 1, k: 'next' });
	});

	it('falls back to the initial value when isValid rejects the stored one', () => {
		window.history.replaceState({ k: 42 }, '');
		expect(renderState().result.current[0]).toBe('default');
	});
});
