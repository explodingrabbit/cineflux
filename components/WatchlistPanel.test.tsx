import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

// jsdom implements <dialog> but not showModal()/close().
beforeAll(() => {
	HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
		this.removeAttribute('open');
		this.dispatchEvent(new Event('close'));
	};
	Element.prototype.scrollTo = () => {};
});

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal('ResizeObserver', class {
		observe() {}
		disconnect() {}
	});
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	}));
	vi.mocked(useSyncedWatchlist).mockReturnValue({
		watchlist: [entry(1, 'Alien'), entry(2, 'Brazil'), entry(3, 'Casablanca')],
		isLoading: false,
		removeFromWatchlist: vi.fn(),
		markWatched: vi.fn(),
		markUnwatched: vi.fn(),
	} as unknown as ReturnType<typeof useSyncedWatchlist>);
	__resetWatchlistPanelForTests();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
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
});
