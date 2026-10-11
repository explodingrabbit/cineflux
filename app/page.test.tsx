import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { WatchlistEntry } from '@/lib/watchlist';
import { SMALL_WATCHLIST_MAX_FILMS } from '@/lib/watchlist/small-list';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import Home from './page';

vi.mock('@/lib/watchlist/sync', () => ({ useSyncedWatchlist: vi.fn() }));
vi.mock('@/components/NewUserHome', () => ({ default: () => <p>new</p> }));
vi.mock('@/components/SmallWatchlistHome', () => ({ default: () => <p>small</p> }));
vi.mock('@/components/ReturningUserHome', () => ({ default: () => <p>full</p> }));

const mockedUseSyncedWatchlist = vi.mocked(useSyncedWatchlist);

const list = (length: number): WatchlistEntry[] =>
	Array.from({ length }, (_, i) => ({ filmId: i + 1, title: `Film ${i + 1}`, year: null, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' }));

const setList = (watchlist: WatchlistEntry[], isLoading = false) => {
	mockedUseSyncedWatchlist.mockReturnValue({ watchlist, isLoading } as ReturnType<typeof useSyncedWatchlist>);
};

beforeEach(() => {
	mockedUseSyncedWatchlist.mockReset();
});

afterEach(() => {
	cleanup();
});

describe('Home', () => {
	it('keeps the small layout when the list grows past the threshold mid-visit', () => {
		setList(list(SMALL_WATCHLIST_MAX_FILMS));
		const { rerender } = render(<Home />);
		expect(screen.getByText('small')).toBeTruthy();

		setList(list(SMALL_WATCHLIST_MAX_FILMS + 2));
		rerender(<Home />);

		expect(screen.getByText('small')).toBeTruthy();
	});

	it('follows the list while it is still loading, and settles once it has', () => {
		setList(list(2), true);
		const { rerender } = render(<Home />);
		expect(screen.getByText('small')).toBeTruthy();

		setList(list(SMALL_WATCHLIST_MAX_FILMS + 10), true);
		rerender(<Home />);
		expect(screen.getByText('full')).toBeTruthy();

		setList(list(SMALL_WATCHLIST_MAX_FILMS + 10));
		rerender(<Home />);
		setList(list(2));
		rerender(<Home />);
		expect(screen.getByText('full')).toBeTruthy();
	});

	it('decides afresh after the list empties', () => {
		setList(list(SMALL_WATCHLIST_MAX_FILMS + 2));
		const { rerender } = render(<Home />);
		expect(screen.getByText('full')).toBeTruthy();

		setList([]);
		rerender(<Home />);
		expect(screen.getByText('new')).toBeTruthy();

		setList(list(1));
		rerender(<Home />);
		expect(screen.getByText('small')).toBeTruthy();
	});

	it('decides afresh on the next visit', () => {
		setList(list(SMALL_WATCHLIST_MAX_FILMS));
		render(<Home />);
		cleanup();

		setList(list(SMALL_WATCHLIST_MAX_FILMS + 2));
		render(<Home />);

		expect(screen.getByText('full')).toBeTruthy();
	});
});
