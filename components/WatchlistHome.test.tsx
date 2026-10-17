import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { __resetLocalStorageStateForTests } from '@/lib/hooks/useLocalStorageState';
import { __resetWatchlistForTests, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import WatchlistHome from './WatchlistHome';

const cardRenders = vi.hoisted(() => new Map<string, number>());

vi.mock('@/lib/cognito/client', () => {
	const auth = { isAuthenticated: false, isLoading: false, user: null };
	return { useAuth: () => auth, onSignOut: () => () => {} };
});

vi.mock('./FilmGridCard', () => ({
	default: function FilmGridCard({ title, onStatusChange }: { title: string; onStatusChange?: (next: WatchStatus | undefined) => void }) {
		cardRenders.set(title, (cardRenders.get(title) ?? 0) + 1);
		return <button onClick={() => onStatusChange?.('watched')}>{title}</button>;
	},
}));

const FILM_COUNT = 12;

const entry = (filmId: number): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: `2026-01-${String(filmId).padStart(2, '0')}T00:00:00.000Z`,
	tone: { energy: 1, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' },
	genres: ['Drama'],
	runtime: 100,
});

const renderedCards = () => [...cardRenders].filter(([, count]) => count > 0).map(([title]) => title);

beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
	__resetWatchlistForTests();
	__resetLocalStorageStateForTests();
	window.localStorage.clear();
	window.localStorage.setItem(
		'cineflux:watchlist',
		JSON.stringify(Array.from({ length: FILM_COUNT }, (_, i) => entry(i + 1)))
	);
	cardRenders.clear();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('WatchlistHome grid rendering', () => {
	it('does not re-render the grid cards when the filters dialog opens', () => {
		render(<WatchlistHome mode="many" />);
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT);
		cardRenders.clear();

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: 'More filters' })[0]);
		});

		expect(renderedCards()).toEqual([]);
	});

	it('re-renders only the card of a film marked watched', () => {
		render(<WatchlistHome mode="many" />);
		cardRenders.clear();

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Film 3' }));
		});

		expect(renderedCards()).toEqual(['Film 3']);
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT);
	});

	it('keeps a film marked watched in the grid until a filter changes', () => {
		render(<WatchlistHome mode="many" />);

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Film 3' }));
		});
		expect(screen.getByRole('button', { name: 'Film 3' })).toBeTruthy();

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: /Fast paced/ })[0]);
		});

		expect(screen.queryByRole('button', { name: 'Film 3' })).toBeNull();
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT - 1);
	});

	const pickSlowBurnInDialog = () => {
		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: 'More filters' })[0]);
		});
		act(() => {
			fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Slow burn/ }));
		});
	};

	it('holds the grid behind the full-screen filters dialog on a phone until it closes', () => {
		vi.stubGlobal('matchMedia', (query: string) => ({
			matches: true,
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
		}));
		render(<WatchlistHome mode="many" />);
		cardRenders.clear();

		pickSlowBurnInDialog();

		expect(renderedCards()).toEqual([]);
		expect(screen.getAllByRole('button', { name: /^Film /, hidden: true })).toHaveLength(FILM_COUNT);

		act(() => {
			fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
		});

		expect(screen.queryAllByRole('button', { name: /^Film / })).toHaveLength(0);
		expect(screen.getByText(/No films match/)).toBeTruthy();
	});

	it('updates the grid behind the filters dialog on wider screens', () => {
		render(<WatchlistHome mode="many" />);

		pickSlowBurnInDialog();

		expect(screen.queryAllByRole('button', { name: /^Film /, hidden: true })).toHaveLength(0);
	});
});
