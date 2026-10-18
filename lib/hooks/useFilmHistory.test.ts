import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
	clearFilmHistory,
	useFilmHistory,
	MAX_VISIBLE_HISTORY,
	MAX_STORED_HISTORY,
	STORAGE_KEY,
	__resetFilmHistoryForTests,
	type FilmHistoryEntry,
} from './useFilmHistory';

vi.mock('../cognito/client', () => ({ onSignOut: vi.fn() }));

type NewEntry = Omit<FilmHistoryEntry, 'viewedAt'>;

const film = (id: number): NewEntry => ({
	id,
	title: `Film ${id}`,
	poster_path: null,
	release_date: null,
});

// Every addEntry() call needs a genuinely later timestamp than the previous
// one. Same-millisecond calls would still sort correctly (ties are broken by
// the stable sort keeping insertion order), but
// advancing time explicitly here keeps each test's intent unambiguous rather
// than leaning on that tie-break.
let clock = 0;
const tick = () => {
	clock += 1000;
	vi.setSystemTime(clock);
};

beforeEach(() => {
	__resetFilmHistoryForTests();
	window.localStorage.clear();
	vi.useFakeTimers();
	clock = 0;
	vi.setSystemTime(clock);
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('useFilmHistory', () => {
	it('loads a trail already in storage', () => {
		const stored: FilmHistoryEntry = { ...film(7), viewedAt: '2026-01-01T00:00:00.000Z' };
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries: [stored] }));

		const { result } = renderHook(() => useFilmHistory());

		expect(result.current.history).toEqual([stored]);
	});

	it('ignores a stored value of the wrong shape', () => {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify([film(7)]));

		const { result } = renderHook(() => useFilmHistory());

		expect(result.current.history).toEqual([]);
	});

	it('starts empty when nothing is stored', () => {
		const { result } = renderHook(() => useFilmHistory());
		expect(result.current.history).toEqual([]);
	});

	it('orders genuinely new films oldest-left, newest-right', () => {
		const { result } = renderHook(() => useFilmHistory());

		act(() => {
			tick();
			result.current.addEntry(film(1));
		});
		act(() => {
			tick();
			result.current.addEntry(film(2));
		});
		act(() => {
			tick();
			result.current.addEntry(film(3));
		});

		expect(result.current.history.map(e => e.id)).toEqual([1, 2, 3]);
	});

	it('bumps a visible revisit’s timestamp without moving it', () => {
		const { result } = renderHook(() => useFilmHistory());

		act(() => {
			tick();
			result.current.addEntry(film(1));
		});
		act(() => {
			tick();
			result.current.addEntry(film(2));
		});
		act(() => {
			tick();
			result.current.addEntry(film(3));
		});

		const originalViewedAt = result.current.history.find(e => e.id === 1)!.viewedAt;

		act(() => {
			tick();
			result.current.addEntry(film(1)); // revisit — still within the display window
		});

		expect(result.current.history.map(e => e.id)).toEqual([1, 2, 3]);
		expect(result.current.history.find(e => e.id === 1)!.viewedAt).not.toBe(originalViewedAt);
	});

	it('catches up a deferred bump once a genuinely new film arrives', () => {
		const { result } = renderHook(() => useFilmHistory());

		act(() => {
			tick();
			result.current.addEntry(film(1));
		});
		act(() => {
			tick();
			result.current.addEntry(film(2));
		});
		act(() => {
			tick();
			result.current.addEntry(film(3));
		});
		act(() => {
			tick();
			result.current.addEntry(film(1)); // revisit, deferred — no reorder yet
		});

		act(() => {
			tick();
			result.current.addEntry(film(4)); // sync point
		});

		// Film 1's revisit is now reflected in its position, and film 4 (the
		// new film) lands at the newest (rightmost) end.
		expect(result.current.history.map(e => e.id)).toEqual([2, 3, 1, 4]);
	});

	it('resyncs a buried revisit immediately, without waiting for a new film', () => {
		const { result } = renderHook(() => useFilmHistory());

		// One more than the display cap, so film 0 falls just outside the
		// visible window.
		for (let i = 0; i < MAX_VISIBLE_HISTORY + 1; i++) {
			act(() => {
				tick();
				result.current.addEntry(film(i));
			});
		}
		expect(result.current.history.map(e => e.id)).not.toContain(0);

		act(() => {
			tick();
			result.current.addEntry(film(0)); // buried revisit
		});

		const ids = result.current.history.map(e => e.id);
		expect(ids[ids.length - 1]).toBe(0);
	});

	it('caps stored history and drops the oldest entries first', () => {
		const { result } = renderHook(() => useFilmHistory());

		const total = MAX_STORED_HISTORY + 10;
		for (let i = 0; i < total; i++) {
			act(() => {
				tick();
				result.current.addEntry(film(i));
			});
		}

		const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!) as {
			entries: FilmHistoryEntry[];
		};
		expect(stored.entries).toHaveLength(MAX_STORED_HISTORY);
		// Films 0..9 were the oldest ten, pushed out by the cap.
		expect(stored.entries.some(e => e.id < 10)).toBe(false);
		expect(stored.entries[0].id).toBe(10);
		expect(stored.entries[stored.entries.length - 1].id).toBe(total - 1);
	});

	it('only returns the most recent films for display', () => {
		const { result } = renderHook(() => useFilmHistory());

		const total = MAX_VISIBLE_HISTORY + 5;
		for (let i = 0; i < total; i++) {
			act(() => {
				tick();
				result.current.addEntry(film(i));
			});
		}

		expect(result.current.history).toHaveLength(MAX_VISIBLE_HISTORY);
		expect(result.current.history.map(e => e.id)).toEqual(
			Array.from({ length: MAX_VISIBLE_HISTORY }, (_, k) => total - MAX_VISIBLE_HISTORY + k)
		);
	});

	it('exposes the full stored trail beyond the display cap via allHistory', () => {
		const { result } = renderHook(() => useFilmHistory());

		const total = MAX_VISIBLE_HISTORY + 5;
		for (let i = 0; i < total; i++) {
			act(() => {
				tick();
				result.current.addEntry(film(i));
			});
		}

		// history stays capped for the strip...
		expect(result.current.history).toHaveLength(MAX_VISIBLE_HISTORY);
		// ...but allHistory (what search matches against) sees everything,
		// including films pushed out of the display window.
		expect(result.current.allHistory).toHaveLength(total);
		expect(result.current.allHistory.map(e => e.id)).toContain(0);
	});
});

describe('sign-out', () => {
	// A static import can't reliably observe a module-top-level call against
	// a vi.mock'd dependency.
	it('registers clearFilmHistory to run on every sign-out', async () => {
		vi.resetModules();
		const { onSignOut: freshOnSignOut } = await import('../cognito/client');
		const { clearFilmHistory: freshClearFilmHistory } = await import('./useFilmHistory');
		expect(vi.mocked(freshOnSignOut)).toHaveBeenCalledWith(freshClearFilmHistory);
	});

	it('clearFilmHistory empties both the visible trail and storage', () => {
		const { result } = renderHook(() => useFilmHistory());

		act(() => {
			tick();
			result.current.addEntry(film(1));
			tick();
			result.current.addEntry(film(2));
		});
		act(() => clearFilmHistory());

		expect(result.current.allHistory).toEqual([]);
		expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({ entries: [] });
	});
});
