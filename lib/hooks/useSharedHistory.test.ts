import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { onSignOut } from '../cognito/client';
import {
	clearSharedHistory,
	recordVisit,
	removeEntry,
	useSharedHistory,
	MAX_SHARED_HISTORY,
	STORAGE_KEY,
	__resetSharedHistoryForTests,
	type SharedHistoryEntry,
} from './useSharedHistory';

vi.mock('../cognito/client', () => ({ onSignOut: vi.fn() }));

const signOutListeners = vi.mocked(onSignOut).mock.calls.map(([listener]) => listener);

const idFor = (n: number) => String(n).padStart(22, 'A');

const snapshot = (n: number): Omit<SharedHistoryEntry, 'viewedAt'> => ({
	shareId: idFor(n),
	name: `List ${n}`,
	filmCount: n,
	posterPaths: [`/p${n}.jpg`, null],
});

let clock = 0;
const tick = () => {
	clock += 1000;
	vi.setSystemTime(clock);
};

beforeEach(() => {
	__resetSharedHistoryForTests();
	window.localStorage.clear();
	vi.useFakeTimers();
	clock = 0;
	vi.setSystemTime(clock);
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const ids = (entries: SharedHistoryEntry[]) => entries.map(e => e.shareId);

describe('useSharedHistory', () => {
	it('records a visit with the time it happened', () => {
		const { result } = renderHook(() => useSharedHistory());
		tick();
		act(() => recordVisit(snapshot(1)));

		expect(result.current).toEqual([{ ...snapshot(1), viewedAt: new Date(1000).toISOString() }]);
		expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).entries).toHaveLength(1);
	});

	it('puts the newest visit first and replaces an existing entry for the same link', () => {
		const { result } = renderHook(() => useSharedHistory());
		act(() => {
			recordVisit(snapshot(1));
			recordVisit(snapshot(2));
			recordVisit({ ...snapshot(1), name: 'Renamed' });
		});

		expect(ids(result.current)).toEqual([idFor(1), idFor(2)]);
		expect(result.current[0].name).toBe('Renamed');
	});

	it('keeps only the newest entries past the cap', () => {
		const { result } = renderHook(() => useSharedHistory());
		act(() => {
			for (let n = 1; n <= MAX_SHARED_HISTORY + 2; n++) recordVisit(snapshot(n));
		});

		expect(result.current).toHaveLength(MAX_SHARED_HISTORY);
		expect(result.current[0].shareId).toBe(idFor(MAX_SHARED_HISTORY + 2));
		expect(ids(result.current)).not.toContain(idFor(1));
		expect(ids(result.current)).not.toContain(idFor(2));
	});

	it('keeps at most 4 posters', () => {
		const { result } = renderHook(() => useSharedHistory());
		act(() => recordVisit({ ...snapshot(1), posterPaths: ['/a', '/b', null, '/d', '/e'] }));

		expect(result.current[0].posterPaths).toEqual(['/a', '/b', null, '/d']);
	});

	it('removes only the given entry', () => {
		const { result } = renderHook(() => useSharedHistory());
		act(() => {
			recordVisit(snapshot(1));
			recordVisit(snapshot(2));
			removeEntry(idFor(1));
		});

		expect(ids(result.current)).toEqual([idFor(2)]);
	});

	it('ignores removing an unknown link', () => {
		act(() => recordVisit(snapshot(1)));
		const stored = window.localStorage.getItem(STORAGE_KEY);
		const { result } = renderHook(() => useSharedHistory());

		act(() => removeEntry(idFor(9)));

		expect(ids(result.current)).toEqual([idFor(1)]);
		expect(window.localStorage.getItem(STORAGE_KEY)).toBe(stored);
	});

	it('drops invalid stored entries and keeps valid ones', () => {
		const valid: SharedHistoryEntry = { ...snapshot(1), viewedAt: '2026-01-01T00:00:00.000Z' };
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
			entries: [
				{ ...valid, shareId: 'too-short' },
				valid,
				{ ...valid, shareId: idFor(2), filmCount: '3' },
				{ ...valid, shareId: idFor(3), posterPaths: [1] },
				{ ...valid, shareId: idFor(4), name: 5 },
				null,
			],
		}));

		const { result } = renderHook(() => useSharedHistory());

		expect(result.current).toEqual([valid]);
	});

	it('ignores a stored value of the wrong shape', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify([snapshot(1)]));
		const { result } = renderHook(() => useSharedHistory());

		expect(result.current).toEqual([]);
	});

	it('clears on sign-out', () => {
		expect(signOutListeners).toContain(clearSharedHistory);
		const { result } = renderHook(() => useSharedHistory());
		act(() => {
			recordVisit(snapshot(1));
			clearSharedHistory();
		});

		expect(result.current).toEqual([]);
		expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({ entries: [] });
	});

	it('renders nothing on the server', () => {
		act(() => recordVisit(snapshot(1)));
		const Probe = () => createElement('span', null, useSharedHistory().length);

		expect(renderToString(createElement(Probe))).toBe('<span>0</span>');
	});
});
