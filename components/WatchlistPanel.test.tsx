import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { __resetHeaderSheetForTests, closeHeaderSheet, openHeaderSheet } from '@/lib/hooks/useHeaderSheet';
import type { WatchlistEntry } from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import WatchlistPanel from './WatchlistPanel';

vi.mock('@/lib/cognito/client', () => {
	const auth = { isAuthenticated: false, isLoading: false, user: null };
	return { useAuth: () => auth, useIsSigningIn: () => false, signIn: () => Promise.resolve('cancelled') };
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
	__resetHeaderSheetForTests();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const rows = () => screen.queryAllByRole('listitem', { hidden: true });
const showWatched = () => fireEvent.click(screen.getByRole('tab', { name: /^Watched/, hidden: true }));
const watchedAt = '2026-02-01T00:00:00.000Z';
const mockWatchlist = (watchlist: WatchlistEntry[]) =>
	vi.mocked(useSyncedWatchlist).mockReturnValue({
		watchlist,
		isLoading: false,
		removeFromWatchlist: vi.fn(),
		markWatched: vi.fn(),
		setWatchStatus: vi.fn(),
	} as unknown as ReturnType<typeof useSyncedWatchlist>);

describe('WatchlistPanel', () => {
	it('mounts no rows while closed', () => {
		render(<WatchlistPanel />);

		expect(rows()).toEqual([]);
	});

	it('shows the current watchlist once opened', () => {
		render(<WatchlistPanel />);

		act(() => openHeaderSheet('watchlist'));

		expect(rows()).toHaveLength(3);
		expect(screen.getByText('Brazil')).toBeTruthy();
	});

	it('keeps the search across closing and reopening', () => {
		render(<WatchlistPanel />);
		act(() => openHeaderSheet('watchlist'));

		fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'braz' } });
		act(() => vi.advanceTimersByTime(250));
		expect(rows()).toHaveLength(1);

		act(() => closeHeaderSheet('watchlist'));
		expect(rows()).toEqual([]);
		act(() => openHeaderSheet('watchlist'));

		expect((screen.getByLabelText('Search watchlist') as HTMLInputElement).value).toBe('braz');
		expect(rows()).toHaveLength(1);
	});

	it('un-watching a film saved straight as watched takes it off the list, and a queued one back to the queue', () => {
		const setWatchStatus = vi.fn();
		vi.mocked(useSyncedWatchlist).mockReturnValue({
			watchlist: [{ ...entry(1, 'Alien'), watchedAt, watchedOnly: true }, { ...entry(2, 'Brazil'), watchedAt }],
			isLoading: false,
			removeFromWatchlist: vi.fn(),
			markWatched: vi.fn(),
			setWatchStatus,
		} as unknown as ReturnType<typeof useSyncedWatchlist>);
		render(<WatchlistPanel />);
		act(() => openHeaderSheet('watchlist'));
		showWatched();

		fireEvent.click(screen.getByRole('button', { name: 'Mark Alien as unwatched', hidden: true }));
		expect(setWatchStatus).toHaveBeenLastCalledWith(1, undefined, expect.any(Function));

		fireEvent.click(screen.getByRole('button', { name: 'Mark Brazil as unwatched', hidden: true }));
		expect(setWatchStatus).toHaveBeenLastCalledWith(2, 'toWatch', expect.any(Function));
	});

	it.each([
		['marking a film watched', 'Mark Brazil as watched'],
		['removing a film', 'Remove Brazil from watchlist'],
	])('moves keyboard focus to the row that takes its place after %s', (_label, buttonName) => {
		const { rerender } = render(<WatchlistPanel />);
		act(() => openHeaderSheet('watchlist'));
		expect(rows()[1].textContent).toContain('Brazil');

		const button = screen.getByRole('button', { name: buttonName, hidden: true });
		button.focus();
		fireEvent.click(button);
		mockWatchlist([entry(1, 'Alien'), entry(3, 'Casablanca')]);
		rerender(<WatchlistPanel />);

		expect(document.activeElement?.closest('li')).toBe(rows()[1]);
	});

	it('links to the landing page from the header', () => {
		render(<WatchlistPanel />);
		act(() => openHeaderSheet('watchlist'));

		const link = screen.getByRole('link', { name: 'What to watch?', hidden: true });
		expect(link.getAttribute('href')).toBe('/');
		expect(link.closest('li')).toBeNull();
	});

	it('hides the landing-page link and chips when the list is empty', () => {
		mockWatchlist([]);
		render(<WatchlistPanel />);
		act(() => openHeaderSheet('watchlist'));

		expect(screen.queryByRole('link', { name: 'What to watch?', hidden: true })).toBeNull();
		expect(screen.queryByRole('tab', { name: /^Unwatched/, hidden: true })).toBeNull();
	});

	describe('chips', () => {
		beforeEach(() => {
			mockWatchlist([
				entry(1, 'Alien'),
				entry(2, 'Brazil'),
				{ ...entry(3, 'Casablanca'), watchedAt },
				{ ...entry(4, 'Dune'), watchedAt: '2026-02-02T00:00:00.000Z', watchedOnly: true },
			]);
		});

		it('opens on Unwatched, with a count on each chip', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			expect(screen.getByRole('tab', { name: /^Unwatched/, hidden: true }).getAttribute('aria-selected')).toBe('true');
			expect(screen.getByRole('tab', { name: 'Unwatched, 2', hidden: true })).toBeTruthy();
			expect(screen.getByRole('tab', { name: 'Watched, 2', hidden: true })).toBeTruthy();
			expect(rows().map(row => row.textContent)).toEqual([
				expect.stringContaining('Brazil'),
				expect.stringContaining('Alien'),
			]);
		});

		it('lists queued-then-watched and watched-only films under Watched', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			showWatched();

			expect(screen.getByRole('tab', { name: /^Watched/, hidden: true }).getAttribute('aria-selected')).toBe('true');
			expect(rows().map(row => row.textContent)).toEqual([
				expect.stringContaining('Dune'),
				expect.stringContaining('Casablanca'),
			]);
		});

		it('dates and orders Watched by when each film was watched', () => {
			vi.setSystemTime(new Date('2026-02-10T00:00:00.000Z'));
			mockWatchlist([
				{ ...entry(1, 'Alien'), watchedAt: '2026-02-09T00:00:00.000Z' },
				{ ...entry(2, 'Brazil'), watchedAt: '2026-02-07T00:00:00.000Z' },
			]);
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			showWatched();

			expect(screen.getByText('Recently watched')).toBeTruthy();
			expect(rows().map(row => row.textContent)).toEqual([
				expect.stringContaining('Yesterday'),
				expect.stringContaining('3d ago'),
			]);
			expect(rows()[0].textContent).toContain('Alien');
		});

		it('orders Watched by the earliest watched date first under "First watched"', () => {
			vi.setSystemTime(new Date('2026-02-10T00:00:00.000Z'));
			mockWatchlist([
				{ ...entry(1, 'Alien'), watchedAt: '2026-02-09T00:00:00.000Z' },
				{ ...entry(2, 'Brazil'), watchedAt: '2026-02-07T00:00:00.000Z' },
			]);
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));
			showWatched();

			fireEvent.click(screen.getByRole('button', { name: 'Recently watched', hidden: true }));
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'First watched', hidden: true }));

			expect(rows().map(row => row.textContent)).toEqual([
				expect.stringContaining('3d ago'),
				expect.stringContaining('Yesterday'),
			]);
			expect(rows()[0].textContent).toContain('Brazil');
		});

		it('are tabs controlling the results, moved between with the arrow keys', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));
			const unwatchedTab = screen.getByRole('tab', { name: /^Unwatched/, hidden: true });
			const watchedTab = screen.getByRole('tab', { name: /^Watched/, hidden: true });
			const panel = screen.getByRole('tabpanel', { hidden: true });

			expect(unwatchedTab.getAttribute('aria-controls')).toBe(panel.id);
			expect(panel.getAttribute('aria-labelledby')).toBe(unwatchedTab.id);
			expect(unwatchedTab.tabIndex).toBe(0);
			expect(watchedTab.tabIndex).toBe(-1);

			unwatchedTab.focus();
			fireEvent.keyDown(unwatchedTab, { key: 'ArrowRight' });

			expect(document.activeElement).toBe(watchedTab);
			expect(watchedTab.getAttribute('aria-selected')).toBe('true');
			expect(panel.getAttribute('aria-labelledby')).toBe(watchedTab.id);
			expect(rows().map(row => row.textContent)).toEqual([
				expect.stringContaining('Dune'),
				expect.stringContaining('Casablanca'),
			]);

			fireEvent.keyDown(watchedTab, { key: 'ArrowRight' });
			expect(document.activeElement).toBe(unwatchedTab);
		});

		it('scopes the search and its count to the active chip', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'a' } });
			act(() => vi.advanceTimersByTime(250));

			expect(rows()).toHaveLength(2);
			expect(screen.getByText('2 of 2 films')).toBeTruthy();

			fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'bra' } });
			act(() => vi.advanceTimersByTime(250));

			expect(rows()).toHaveLength(1);
			expect(screen.getByText('1 of 2 films')).toBeTruthy();
		});

		it('says what belongs on each chip when it is empty', () => {
			mockWatchlist([entry(1, 'Alien')]);
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			showWatched();

			expect(screen.getByText('Films you mark as watched will show up here.')).toBeTruthy();
		});

		it('points at matches in the other chip, and switches to them', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'dun' } });
			act(() => vi.advanceTimersByTime(250));

			expect(rows()).toEqual([]);
			expect(screen.queryByRole('button', { name: 'Clear search', hidden: true })).toBeNull();
			fireEvent.click(screen.getByRole('button', { name: '1 match in Watched', hidden: true }));

			expect(screen.getByRole('tab', { name: /^Watched/, hidden: true }).getAttribute('aria-selected')).toBe('true');
			expect(rows().map(row => row.textContent)).toEqual([expect.stringContaining('Dune')]);
		});

		it('names the active chip when a search matches nothing, and clears it', () => {
			render(<WatchlistPanel />);
			act(() => openHeaderSheet('watchlist'));

			fireEvent.change(screen.getByLabelText('Search watchlist'), { target: { value: 'zzz' } });
			act(() => vi.advanceTimersByTime(250));

			expect(screen.getByText(/No films match .zzz. in Unwatched\./)).toBeTruthy();
			fireEvent.click(screen.getByRole('button', { name: 'Clear search', hidden: true }));
			act(() => vi.advanceTimersByTime(250));
			expect(rows()).toHaveLength(2);
		});
	});
});
