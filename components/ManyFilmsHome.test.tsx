import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { inDailyOrder, localDayKey } from '@/lib/daily-order';
import { __resetLocalStorageStateForTests } from '@/lib/hooks/useLocalStorageState';
import { __resetWatchlistForTests, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import ManyFilmsHome from './ManyFilmsHome';

const cardRenders = vi.hoisted(() => new Map<string, number>());

vi.mock('@/lib/cognito/client', async () => {
	const { fakeAuthClient } = await import('@/lib/cognito/client.fake');
	return fakeAuthClient({ isAuthenticated: false, isLoading: false, user: null });
});

vi.mock('./FilmGridCard', () => ({
	default: function FilmGridCard({ title, onStatusChange }: { title: string; onStatusChange?: (next: WatchStatus | undefined) => void }) {
		cardRenders.set(title, (cardRenders.get(title) ?? 0) + 1);
		return <button onClick={() => onStatusChange?.('watched')}>{title}</button>;
	},
}));

const FILM_COUNT = 10;
// The one film leaning slow, so the Slow burn pole has something to pick.
const SLOW_FILM_ID = FILM_COUNT;

const entry = (filmId: number): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: `2026-01-${String(filmId).padStart(2, '0')}T00:00:00.000Z`,
	tone: { energy: filmId === SLOW_FILM_ID ? -1 : 1, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' },
	genres: ['Drama'],
	runtime: 100,
});

const renderedCards = () => [...cardRenders].filter(([, count]) => count > 0).map(([title]) => title);

beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
	__resetWatchlistForTests();
	__resetLocalStorageStateForTests();
	window.history.replaceState(null, '');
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

describe('ManyFilmsHome grid rendering', () => {
	it('does not re-render the grid cards when the filters dialog opens', () => {
		render(<ManyFilmsHome />);
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT);
		cardRenders.clear();

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: 'Genres & providers' })[0]);
		});

		expect(renderedCards()).toEqual([]);
	});

	it('opens the filters dialog at Genre from its button, and at the top from the mobile bar', () => {
		render(<ManyFilmsHome />);

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: 'Genres & providers' })[0]);
		});
		expect(document.activeElement).toBe(within(screen.getByRole('dialog')).getByRole('button', { name: 'Drama, 10' }));

		act(() => {
			screen.getByRole('dialog').closest('dialog')?.close();
		});
		(document.activeElement as HTMLElement | null)?.blur();
		act(() => {
			fireEvent.click(screen.getByRole('button', { name: /Set the mood/ }));
		});
		expect(document.activeElement).not.toBe(within(screen.getByRole('dialog')).getByRole('button', { name: 'Drama, 10' }));
	});

	it('re-renders only the card of a film marked watched', () => {
		render(<ManyFilmsHome />);
		cardRenders.clear();

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Film 3' }));
		});

		expect(renderedCards()).toEqual(['Film 3']);
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT);
	});

	it('keeps a film marked watched in the grid until a filter changes', () => {
		render(<ManyFilmsHome />);

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Film 3' }));
		});
		expect(screen.getByRole('button', { name: 'Film 3' })).toBeTruthy();

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: /Fast paced/ })[0]);
		});

		expect(screen.queryByRole('button', { name: 'Film 3' })).toBeNull();
		expect(screen.getAllByRole('button', { name: /^Film / })).toHaveLength(FILM_COUNT - 2);
	});

	const pickSlowBurnInDialog = () => {
		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: 'Genres & providers' })[0]);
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
		render(<ManyFilmsHome />);
		cardRenders.clear();

		pickSlowBurnInDialog();

		expect(renderedCards()).toEqual([]);
		expect(screen.getAllByRole('button', { name: /^Film /, hidden: true })).toHaveLength(FILM_COUNT);

		act(() => {
			fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
		});

		expect(screen.getAllByRole('button', { name: /^Film / }).map(card => card.textContent)).toEqual([`Film ${SLOW_FILM_ID}`]);
	});

	it('updates the grid behind the filters dialog on wider screens', () => {
		render(<ManyFilmsHome />);

		pickSlowBurnInDialog();

		expect(screen.getAllByRole('button', { name: /^Film /, hidden: true })).toHaveLength(1);
	});
});

const stubOneSuggestion = () => {
	const pick = { title: 'Theme Pick', release_year: '1990', reason: '' };
	vi.stubGlobal('fetch', vi.fn(async (input: string) => {
		const url = new URL(input, 'http://localhost');
		if (url.pathname === '/api/film/cached-paths') {
			const groups = [{ category: 'thematic', dimension: 'plot', title: 'Plot', explanation: '', films: [pick] }];
			return new Response(JSON.stringify({ films: { [String(FILM_COUNT)]: { movie: 'Film', groups } } }));
		}
		if (url.pathname === '/api/film/search') {
			const result = { adult: false, id: 900, title: pick.title, poster_path: '/pick.jpg', release_date: '1990-05-01', vote_average: 7, vote_count: 100 };
			return new Response(JSON.stringify({ results: [result] }));
		}
		throw new Error('offline');
	}));
};

describe('ManyFilmsHome Suggested row', () => {
	it('shows the suggestions below the results grid', async () => {
		stubOneSuggestion();

		// A fresh SWR cache, so the earlier tests' empty, offline result for
		// the same seeds isn't reused.
		render(<SWRConfig value={{ provider: () => new Map() }}><ManyFilmsHome /></SWRConfig>);

		const suggestion = await waitFor(() => screen.getByRole('link', { name: 'Theme Pick' }));
		const lastGridCard = screen.getAllByRole('button', { name: /^Film / }).at(-1)!;
		expect(lastGridCard.compareDocumentPosition(suggestion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(screen.getByRole('heading', { name: 'More like the films on your list' })).toBeTruthy();

		const scrollIntoView = vi.fn();
		document.getElementById('suggested')!.scrollIntoView = scrollIntoView;
		fireEvent.click(screen.getByRole('button', { name: 'Jump to suggestions' }));
		expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
	});

	it('keeps a suggestion marked watched out of the grid and the unwatched count', async () => {
		stubOneSuggestion();
		render(<SWRConfig value={{ provider: () => new Map() }}><ManyFilmsHome /></SWRConfig>);
		const markWatched = await waitFor(() => screen.getByRole('button', { name: 'Mark Theme Pick as watched' }));

		act(() => {
			fireEvent.click(markWatched);
		});

		expect(screen.getByRole('button', { name: 'Mark Theme Pick as unwatched' })).toBeTruthy();
		// The grid holds exactly one page, so an eleventh film would bring up Show all.
		expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
		expect(screen.getByText(`${FILM_COUNT} of ${FILM_COUNT} unwatched films`)).toBeTruthy();
	});

	it('offers no Jump link when there are no suggestions', async () => {
		render(<SWRConfig value={{ provider: () => new Map() }}><ManyFilmsHome /></SWRConfig>);

		await waitFor(() => expect(screen.queryByText('Suggested')).toBeNull());
		expect(screen.queryByRole('button', { name: 'Jump to suggestions' })).toBeNull();
	});
});

describe('ManyFilmsHome results paging', () => {
	const LONG_LIST = 30;

	beforeEach(() => {
		window.localStorage.setItem(
			'cineflux:watchlist',
			JSON.stringify(Array.from({ length: LONG_LIST }, (_, i) => entry(i + 1)))
		);
	});

	const gridCards = () => screen.getAllByRole('button', { name: /^Film / });
	const showAll = () => act(() => {
		fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
	});

	it('shows ten films, then every film at once', () => {
		render(<ManyFilmsHome />);
		expect(gridCards()).toHaveLength(10);
		expect(screen.getByText(`Showing 10 of ${LONG_LIST}`)).toBeTruthy();

		showAll();
		expect(gridCards()).toHaveLength(LONG_LIST);
		expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
	});

	it('still shows every match after a filter changes', () => {
		render(<ManyFilmsHome />);
		showAll();

		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: /Fast paced/ })[0]);
		});

		expect(gridCards()).toHaveLength(LONG_LIST - 1);
	});

	it('still shows every film on going back to the page', () => {
		const { unmount } = render(<ManyFilmsHome />);
		showAll();
		unmount();

		render(<ManyFilmsHome />);

		expect(gridCards()).toHaveLength(LONG_LIST);
	});

	it('starts at ten again on a fresh visit to the page', () => {
		const { unmount } = render(<ManyFilmsHome />);
		showAll();
		unmount();
		window.history.pushState(null, '');

		render(<ManyFilmsHome />);

		expect(gridCards()).toHaveLength(10);
	});

	it('keeps every film showing when one is marked watched', () => {
		render(<ManyFilmsHome />);
		showAll();

		act(() => {
			fireEvent.click(gridCards()[15]);
		});

		expect(gridCards()).toHaveLength(LONG_LIST);
	});
});

describe('ManyFilmsHome sorting', () => {
	const sortTrigger = (name: string) => screen.getByRole('button', { name });
	const openSortMenu = (name: string) => act(() => {
		fireEvent.click(sortTrigger(name));
	});
	const pickFastPaced = () => act(() => {
		fireEvent.click(screen.getAllByRole('button', { name: /Fast paced/ })[0]);
	});
	const pickSlowBurn = () => act(() => {
		fireEvent.click(screen.getAllByRole('button', { name: /Slow burn/ })[0]);
	});

	it('lists the newest additions first while no filter is set', () => {
		render(<ManyFilmsHome />);

		expect(screen.getAllByRole('button', { name: /^Film / })[0].textContent).toBe(`Film ${FILM_COUNT}`);
		expect(sortTrigger('Recently added')).toBeTruthy();
	});

	it('can list the oldest additions first', () => {
		render(<ManyFilmsHome />);

		openSortMenu('Recently added');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'First added' }));
		});

		expect(screen.getAllByRole('button', { name: /^Film / })[0].textContent).toBe('Film 1');
	});

	it('can shuffle the list in an order that holds for the day', () => {
		render(<ManyFilmsHome />);

		openSortMenu('Recently added');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Shuffled' }));
		});

		const ids = Array.from({ length: FILM_COUNT }, (_, i) => i + 1);
		const expected = inDailyOrder(ids, localDayKey(new Date()), String).map(id => `Film ${id}`);
		expect(screen.getAllByRole('button', { name: /^Film / }).map(card => card.textContent)).toEqual(expected);
	});

	it('offers best match only once a mood is picked, and switches to it', () => {
		render(<ManyFilmsHome />);

		openSortMenu('Recently added');
		expect(screen.queryByRole('menuitemradio', { name: 'Best match' })).toBeNull();
		openSortMenu('Recently added');

		pickFastPaced();

		openSortMenu('Best match');
		expect(screen.getByRole('menuitemradio', { name: 'Best match' })).toBeTruthy();
	});

	it('switches a sort the visitor picked to best match when a filter is set', () => {
		render(<ManyFilmsHome />);

		openSortMenu('Recently added');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title A–Z' }));
		});
		pickFastPaced();

		expect(sortTrigger('Best match')).toBeTruthy();
	});

	it('keeps a sort the visitor picked while filtered when another filter changes', () => {
		render(<ManyFilmsHome />);

		pickFastPaced();
		openSortMenu('Best match');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title A–Z' }));
		});
		pickSlowBurn();

		expect(sortTrigger('Title A–Z')).toBeTruthy();
	});

	it('brings back the sort picked while filtered when a filter is cleared and set again', () => {
		render(<ManyFilmsHome />);

		pickFastPaced();
		openSortMenu('Best match');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title A–Z' }));
		});
		pickFastPaced();
		pickFastPaced();

		expect(sortTrigger('Title A–Z')).toBeTruthy();
	});

	it('brings back the sort picked while unfiltered when the last filter is cleared', () => {
		render(<ManyFilmsHome />);

		openSortMenu('Recently added');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'First added' }));
		});
		pickFastPaced();
		expect(sortTrigger('Best match')).toBeTruthy();

		pickFastPaced();
		expect(sortTrigger('First added')).toBeTruthy();
	});

	it('keeps a sort the visitor picked on going back to the page', () => {
		const { unmount } = render(<ManyFilmsHome />);
		openSortMenu('Recently added');
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'First added' }));
		});
		unmount();

		render(<ManyFilmsHome />);

		expect(sortTrigger('First added')).toBeTruthy();
		expect(screen.getAllByRole('button', { name: /^Film / })[0].textContent).toBe('Film 1');
	});

	it('goes back to recently added when the last filter is cleared', () => {
		render(<ManyFilmsHome />);

		pickFastPaced();
		expect(sortTrigger('Best match')).toBeTruthy();

		pickFastPaced();
		expect(sortTrigger('Recently added')).toBeTruthy();
	});
});
