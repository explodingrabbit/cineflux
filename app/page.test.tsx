import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { WatchlistEntry } from '@/lib/watchlist';
import { FEW_UNWATCHED_MAX } from '@/lib/watchlist/few-unwatched';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import Home from './page';

vi.mock('@/lib/watchlist/sync', () => ({ useSyncedWatchlist: vi.fn() }));
vi.mock('@/components/NewUserHome', () => ({ default: () => <p>new</p> }));
const watchlistHomeMounts = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/components/WatchlistHome', async () => {
	const { useState } = await import('react');
	return {
		default: function WatchlistHome({ mode }: { mode: string }) {
			const [mount] = useState(() => ++watchlistHomeMounts.count);
			return <p data-mount={mount}>{mode}</p>;
		},
	};
});

const mockedUseSyncedWatchlist = vi.mocked(useSyncedWatchlist);

// The first `unwatched` films are unwatched, the rest watched.
const list = (unwatched: number, watched = 0): WatchlistEntry[] =>
	Array.from({ length: unwatched + watched }, (_, i) => ({
		filmId: i + 1,
		title: `Film ${i + 1}`,
		year: null,
		posterPath: null,
		addedAt: '2026-01-01T00:00:00.000Z',
		...(i >= unwatched && { watchedAt: '2026-01-02T00:00:00.000Z' }),
	}));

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
	it('keeps few mode when unwatched films grow past the threshold mid-visit', () => {
		setList(list(FEW_UNWATCHED_MAX));
		const { rerender } = render(<Home />);
		expect(screen.getByText('few')).toBeTruthy();

		setList(list(FEW_UNWATCHED_MAX + 2));
		rerender(<Home />);

		expect(screen.getByText('few')).toBeTruthy();
	});

	it('picks few mode for a long list with few unwatched films', () => {
		setList(list(FEW_UNWATCHED_MAX, 20));
		render(<Home />);

		expect(screen.getByText('few')).toBeTruthy();
	});

	it('keeps many mode when films are marked watched mid-visit', () => {
		setList(list(FEW_UNWATCHED_MAX + 2));
		const { rerender } = render(<Home />);
		expect(screen.getByText('many')).toBeTruthy();

		setList(list(1, FEW_UNWATCHED_MAX + 1));
		rerender(<Home />);

		expect(screen.getByText('many')).toBeTruthy();
	});

	it('follows the list while it is still loading, and settles once it has', () => {
		setList(list(2), true);
		const { rerender } = render(<Home />);
		expect(screen.getByText('few')).toBeTruthy();

		setList(list(FEW_UNWATCHED_MAX + 10), true);
		rerender(<Home />);
		expect(screen.getByText('many')).toBeTruthy();

		setList(list(FEW_UNWATCHED_MAX + 10));
		rerender(<Home />);
		setList(list(2));
		rerender(<Home />);
		expect(screen.getByText('many')).toBeTruthy();
	});

	it('mounts a fresh page when the mode changes', () => {
		setList(list(FEW_UNWATCHED_MAX + 1), true);
		const { rerender } = render(<Home />);
		const manyMount = screen.getByText('many').dataset.mount;

		setList(list(1), true);
		rerender(<Home />);

		expect(screen.getByText('few').dataset.mount).not.toBe(manyMount);
	});

	it('decides afresh after the list empties', () => {
		setList(list(FEW_UNWATCHED_MAX + 2));
		const { rerender } = render(<Home />);
		expect(screen.getByText('many')).toBeTruthy();

		setList([]);
		rerender(<Home />);
		expect(screen.getByText('new')).toBeTruthy();

		setList(list(1));
		rerender(<Home />);
		expect(screen.getByText('few')).toBeTruthy();
	});

	it('decides afresh on the next visit', () => {
		setList(list(FEW_UNWATCHED_MAX));
		render(<Home />);
		cleanup();

		setList(list(FEW_UNWATCHED_MAX + 2));
		render(<Home />);

		expect(screen.getByText('many')).toBeTruthy();
	});
});
