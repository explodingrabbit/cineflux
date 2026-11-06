import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { __resetWatchlistPanelForTests, closeWatchlistPanel, openWatchlistPanel } from '@/lib/hooks/useWatchlistPanel';
import type { WatchlistEntry } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import WatchlistPanel from './WatchlistPanel';

vi.mock('@/lib/cognito/client', () => {
	const auth = { isAuthenticated: false, isLoading: false, user: null, signinPopup: () => {} };
	return { useAuth: () => auth };
});
vi.mock('@/lib/watchlist/sync', () => ({ useSyncedWatchlist: vi.fn() }));

const entry = (filmId: number, title: string): WatchlistEntry => ({
	filmId,
	title,
	year: 2000,
	posterPath: null,
	addedAt: `2026-01-0${filmId}T00:00:00.000Z`,
});

beforeEach(() => {
	vi.useFakeTimers();
	vi.mocked(useSyncedWatchlist).mockReturnValue({
		watchlist: [entry(1, 'Alien'), entry(2, 'Brazil'), entry(3, 'Casablanca')],
		isLoading: false,
		removeFromWatchlist: vi.fn(),
		markWatched: vi.fn(),
		setWatchStatus: vi.fn(),
	} as unknown as ReturnType<typeof useSyncedWatchlist>);
	__resetWatchlistPanelForTests();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const rows = () => screen.queryAllByRole('listitem', { hidden: true });

describe('WatchlistPanel', () => {
	it('mounts no rows while closed', () => {
		render(<WatchlistPanel />);

		expect(rows()).toEqual([]);
	});

	it('shows the current watchlist once opened', () => {
		render(<WatchlistPanel />);

		act(() => openWatchlistPanel());

		expect(rows()).toHaveLength(3);
		expect(screen.getByText('Brazil')).toBeTruthy();
	});

	it('keeps the search across closing and reopening', () => {
		render(<WatchlistPanel />);
		act(() => openWatchlistPanel());

		fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'braz' } });
		act(() => vi.advanceTimersByTime(250));
		expect(rows()).toHaveLength(1);

		act(() => closeWatchlistPanel());
		expect(rows()).toEqual([]);
		act(() => openWatchlistPanel());

		expect((screen.getByLabelText('Search watchlist') as HTMLInputElement).value).toBe('braz');
		expect(rows()).toHaveLength(1);
	});

	it('un-watching a film saved straight as watched takes it off the list, and a queued one back to the queue', () => {
		const setWatchStatus = vi.fn();
		const watchedAt = '2026-02-01T00:00:00.000Z';
		vi.mocked(useSyncedWatchlist).mockReturnValue({
			watchlist: [{ ...entry(1, 'Alien'), watchedAt, watchedOnly: true }, { ...entry(2, 'Brazil'), watchedAt }],
			isLoading: false,
			removeFromWatchlist: vi.fn(),
			markWatched: vi.fn(),
			setWatchStatus,
		} as unknown as ReturnType<typeof useSyncedWatchlist>);
		render(<WatchlistPanel />);
		act(() => openWatchlistPanel());

		fireEvent.click(screen.getByRole('button', { name: 'Mark Alien as unwatched', hidden: true }));
		expect(setWatchStatus).toHaveBeenLastCalledWith(1, undefined, expect.any(Function));

		fireEvent.click(screen.getByRole('button', { name: 'Mark Brazil as unwatched', hidden: true }));
		expect(setWatchStatus).toHaveBeenLastCalledWith(2, 'toWatch', expect.any(Function));
	});
});
