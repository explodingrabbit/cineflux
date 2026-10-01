import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useLocalStorageState, __resetLocalStorageStateForTests } from './useLocalStorageState';

beforeEach(() => {
	// The hook stores its state in a module-level registry, keyed by storage
	// key (by design — see useLocalStorageState.ts), so it can be shared
	// across every call site for a given key. That same registry would
	// otherwise leak between test cases.
	__resetLocalStorageStateForTests();
	window.localStorage.clear();
});

afterEach(() => {
	cleanup();
});

describe('useLocalStorageState', () => {
	it('starts at the initial value when nothing is stored', () => {
		const { result } = renderHook(() => useLocalStorageState('k', 'default'));
		expect(result.current[0]).toBe('default');
	});

	it('picks up an already-stored value instead of the initial value', () => {
		window.localStorage.setItem('k', JSON.stringify('stored'));
		const { result } = renderHook(() => useLocalStorageState('k', 'default'));
		expect(result.current[0]).toBe('stored');
	});

	it('persists a plain-value update to localStorage', () => {
		const { result } = renderHook(() => useLocalStorageState('k', 'default'));

		act(() => {
			result.current[1]('next');
		});

		expect(result.current[0]).toBe('next');
		expect(JSON.parse(window.localStorage.getItem('k')!)).toBe('next');
	});

	it('supports a functional updater, same as useState', () => {
		const { result } = renderHook(() => useLocalStorageState('k', { count: 1 }));

		act(() => {
			result.current[1](prev => ({ count: prev.count + 1 }));
		});

		expect(result.current[0]).toEqual({ count: 2 });
	});

	it('shares state across independent hook instances for the same key', () => {
		const a = renderHook(() => useLocalStorageState('k', 'default'));
		const b = renderHook(() => useLocalStorageState('k', 'default'));

		act(() => {
			a.result.current[1]('from-a');
		});

		expect(b.result.current[0]).toBe('from-a');
	});

	it('keeps separate keys independent', () => {
		const a = renderHook(() => useLocalStorageState('a', 'default-a'));
		const b = renderHook(() => useLocalStorageState('b', 'default-b'));

		act(() => {
			a.result.current[1]('changed');
		});

		expect(b.result.current[0]).toBe('default-b');
	});

	it('falls back to the initial value when the stored JSON is corrupt', () => {
		window.localStorage.setItem('k', 'not valid json{');
		const { result } = renderHook(() => useLocalStorageState('k', 'default'));
		expect(result.current[0]).toBe('default');
	});

	it('falls back to the initial value when isValid rejects the stored value', () => {
		window.localStorage.setItem('k', JSON.stringify({ wrong: 'shape' }));
		const isValid = (value: unknown): boolean => typeof value === 'string';

		const { result } = renderHook(() => useLocalStorageState('k', 'default', isValid));

		expect(result.current[0]).toBe('default');
	});
});
