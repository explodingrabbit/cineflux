import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { inDailyOrder, localDayKey } from '@/lib/daily-order';
import { __resetLocalStorageStateForTests } from '@/lib/hooks/useLocalStorageState';
import { recordVisit, STORAGE_KEY as SHARED_HISTORY_KEY, __resetSharedHistoryForTests, type SharedHistoryEntry } from '@/lib/hooks/useSharedHistory';
import { __resetWatchlistForTests, type FilmTone, type WatchlistEntry } from '@/lib/watchlist';
import type { SharedFilm } from '@/lib/watchlist/shared';
import { __resetShareLinkForTests } from '@/lib/watchlist/shareLink';
import { __resetSharedEnrichmentForTests } from '@/lib/watchlist/sharedEnrichment';
import { __resetToneSweepForTests } from '@/lib/watchlist/enrichment';
import SharedWatchlistHome from './SharedWatchlistHome';

const auth = vi.hoisted(() => ({
	isAuthenticated: false,
	isLoading: false,
	user: null as { access_token: string } | null,
}));

const signIn = vi.hoisted(() => vi.fn<() => Promise<'signedIn' | 'cancelled' | 'failed' | 'ignored'>>(() => Promise.resolve('cancelled')));

vi.mock('@/lib/cognito/client', async () => {
	const { fakeAuthClient } = await import('@/lib/cognito/client.fake');
	return fakeAuthClient(auth, signIn);
});

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';
const WATCHLIST_KEY = 'cineflux:watchlist';

const tone = (energy: number): FilmTone => ({ energy, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' });

const film = (filmId: number, extra: Partial<SharedFilm> = {}): SharedFilm => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000 + filmId,
	posterPath: null,
	genres: ['Drama'],
	runtime: 100,
	tone: tone(1),
	...extra,
});

const films = (count: number, extra: (filmId: number) => Partial<SharedFilm> = () => ({})) =>
	Array.from({ length: count }, (_, i) => film(i + 1, extra(i + 1)));

const ownEntry = (filmId: number, extra: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000 + filmId,
	posterPath: null,
	addedAt: '2025-06-01T00:00:00.000Z',
	tone: tone(1),
	...extra,
});

type Responder = (url: string) => Response | Promise<Response> | undefined;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
const fetchedUrls = () => fetchMock.mock.calls.map(([url]) => String(url));

const stubFetch = (sharedFilms: SharedFilm[] | Response, respond: Responder = () => undefined) => {
	fetchMock = vi.fn(async (input: RequestInfo | URL) => {
		const url = String(input);
		const custom = respond(url);
		if (custom) return custom;
		if (url === `/api/shared/${SHARE_ID}`) return sharedFilms instanceof Response ? sharedFilms : json({ films: sharedFilms });
		throw new Error(`offline: ${url}`);
	});
	vi.stubGlobal('fetch', fetchMock);
};

const renderPage = () => render(
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
		<SharedWatchlistHome shareId={SHARE_ID} />
	</SWRConfig>
);

const seedOwnWatchlist = (entries: WatchlistEntry[]) => {
	window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(entries));
};

const storedWatchlist = (): WatchlistEntry[] => JSON.parse(window.localStorage.getItem(WATCHLIST_KEY) ?? '[]');

const bookmark = (title: string) => screen.getByRole('button', { name: `Add ${title} to watchlist` });
const queuedBookmark = (title: string) => screen.getByRole('button', { name: `Remove ${title} from watchlist` });

const openFilters = () => {
	act(() => {
		fireEvent.click(screen.getAllByRole('button', { name: 'Genres & providers' })[0]);
	});
};

beforeEach(() => {
	__resetWatchlistForTests();
	__resetLocalStorageStateForTests();
	__resetSharedEnrichmentForTests();
	__resetToneSweepForTests();
	__resetSharedHistoryForTests();
	__resetShareLinkForTests();
	auth.isAuthenticated = false;
	auth.user = null;
	window.history.replaceState(null, '');
	window.localStorage.clear();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('SharedWatchlistHome history', () => {
	const OTHER_ID = '0000000000000000000002';
	const storedHistory = (): SharedHistoryEntry[] => JSON.parse(window.localStorage.getItem(SHARED_HISTORY_KEY) ?? '{"entries":[]}').entries;
	const posters = (count: number) => films(count, filmId => ({ posterPath: filmId === 2 ? null : `/p${filmId}.jpg` }));

	it('records a loaded list once, with its name, count and first 4 posters', async () => {
		stubFetch(json({ name: 'Sam’s watchlist', films: posters(6) }));
		const { rerender } = renderPage();

		await waitFor(() => expect(storedHistory()).toHaveLength(1));
		const [entry] = storedHistory();
		expect(entry).toMatchObject({
			shareId: SHARE_ID,
			name: 'Sam’s watchlist',
			filmCount: 6,
			posterPaths: ['/p1.jpg', null, '/p3.jpg', '/p4.jpg'],
		});

		const setItem = vi.spyOn(Storage.prototype, 'setItem');
		rerender(
			<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
				<SharedWatchlistHome shareId={SHARE_ID} />
			</SWRConfig>
		);
		await screen.findByRole('link', { name: 'Film 1' });
		expect(setItem.mock.calls.filter(([key]) => key === SHARED_HISTORY_KEY)).toEqual([]);
		setItem.mockRestore();
	});

	it('removes the entry when the link isn\'t found, and doesn\'t add an unknown one', async () => {
		recordVisit({ shareId: SHARE_ID, name: null, filmCount: 3, posterPaths: [] });
		recordVisit({ shareId: OTHER_ID, name: null, filmCount: 3, posterPaths: [] });
		stubFetch(json({ error: 'Not found' }, 404));
		renderPage();

		await screen.findByText('This link doesn’t work. Check you have the whole address.');
		expect(storedHistory().map(entry => entry.shareId)).toEqual([OTHER_ID]);
	});

	it('leaves the history alone when loading fails', async () => {
		recordVisit({ shareId: SHARE_ID, name: 'Old', filmCount: 3, posterPaths: [] });
		const before = window.localStorage.getItem(SHARED_HISTORY_KEY);
		stubFetch(json({ error: 'down' }, 500));
		renderPage();

		await screen.findByRole('button', { name: 'Retry' });
		expect(window.localStorage.getItem(SHARED_HISTORY_KEY)).toBe(before);
	});

	it('doesn\'t record the viewer\'s own link', async () => {
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token' };
		stubFetch(json({ name: null, films: films(2) }), url => {
			if (url === '/api/watchlist/share') return json({ shareId: SHARE_ID, name: null });
			return undefined;
		});
		renderPage();

		await screen.findByRole('link', { name: 'Film 1' });
		await waitFor(() => expect(fetchedUrls()).toContain('/api/watchlist/share'));
		await act(async () => {});
		expect(storedHistory()).toEqual([]);
	});

	it('records someone else\'s link when signed in', async () => {
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token' };
		stubFetch(json({ name: null, films: films(2) }), url => {
			if (url === '/api/watchlist/share') return json({ shareId: OTHER_ID, name: null });
			return undefined;
		});
		renderPage();

		await waitFor(() => expect(storedHistory().map(entry => entry.shareId)).toEqual([SHARE_ID]));
	});

	it('records the link when the viewer\'s own can\'t be looked up', async () => {
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token' };
		stubFetch(json({ name: null, films: films(2) }), url => {
			if (url === '/api/watchlist/share') return json({ error: 'down' }, 500);
			return undefined;
		});
		renderPage();

		await waitFor(() => expect(storedHistory().map(entry => entry.shareId)).toEqual([SHARE_ID]));
	});
});

describe('SharedWatchlistHome states', () => {
	it('says when the link doesn\'t open a list', async () => {
		stubFetch(json({ error: 'Not found' }, 404));
		renderPage();

		expect(await screen.findByText('This link doesn’t work. Check you have the whole address.')).toBeTruthy();
		expect(screen.getByRole('link', { name: 'Start your own watchlist' }).getAttribute('href')).toBe('/');
	});

	it('says when there\'s nothing unwatched', async () => {
		stubFetch([]);
		renderPage();

		expect(await screen.findByText('There’s nothing unwatched on this list right now.')).toBeTruthy();
	});

	it('offers a retry when loading fails', async () => {
		let attempts = 0;
		stubFetch([], url => {
			if (url !== `/api/shared/${SHARE_ID}`) return undefined;
			attempts++;
			return attempts === 1 ? json({ error: 'down' }, 500) : json({ films: films(2) });
		});
		renderPage();

		fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('link', { name: 'Film 1' })).toBeTruthy();
	});

	it('shows 5 films as a plain grid, without filters, search, sort or suggestions', async () => {
		stubFetch(films(5));
		renderPage();

		expect(await screen.findAllByRole('link', { name: /^Film / })).toHaveLength(5);
		expect(screen.queryByRole('button', { name: 'Genres & providers' })).toBeNull();
		expect(screen.queryByRole('textbox', { name: 'Search watchlist' })).toBeNull();
		expect(screen.queryByText('Suggested')).toBeNull();
	});

	it('shows 6 films with filters, search and sort', async () => {
		stubFetch(films(6));
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		expect(screen.getAllByRole('button', { name: 'Genres & providers' }).length).toBeGreaterThan(0);
		expect(screen.getByRole('textbox', { name: 'Search watchlist' })).toBeTruthy();
		expect(screen.getByText('6 of 6 unwatched films')).toBeTruthy();
	});
});

describe('SharedWatchlistHome sorting', () => {
	const sortTrigger = (name: string) => screen.getByRole('button', { name });
	const cardTitles = () => screen.getAllByRole('link', { name: /^Film / }).map(link => link.getAttribute('aria-label'));

	it('starts shuffled, in an order that holds for the day and is the same for everyone with the link', async () => {
		stubFetch(films(8));
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		expect(sortTrigger('Shuffled')).toBeTruthy();
		const ids = Array.from({ length: 8 }, (_, i) => i + 1);
		expect(cardTitles()).toEqual(inDailyOrder(ids, `${SHARE_ID}:${localDayKey(new Date())}`, String).map(id => `Film ${id}`));
	});

	it('can still list the newest additions first', async () => {
		stubFetch(films(8));
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		act(() => {
			fireEvent.click(sortTrigger('Shuffled'));
		});
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Recently added' }));
		});

		expect(cardTitles()).toEqual(films(8).map(f => f.title));
	});
});

describe('SharedWatchlistHome and the visitor\'s own watchlist', () => {
	it('shows every poster as already on the list when the films are all on it', async () => {
		seedOwnWatchlist(films(6).map(f => ownEntry(f.filmId)));
		stubFetch(films(6));
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		for (let filmId = 1; filmId <= 6; filmId++) {
			expect(queuedBookmark(`Film ${filmId}`)).toBeTruthy();
		}
	});

	it('reaches the poster link and the bookmark as separate stops', async () => {
		stubFetch(films(2));
		renderPage();

		const link = await screen.findByRole('link', { name: 'Film 1' });
		const button = bookmark('Film 1');
		expect(link.tagName).toBe('A');
		expect(button.tagName).toBe('BUTTON');
		expect(link.contains(button)).toBe(false);
	});

	it('saves an added film as added now, not with the made-up date', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-12-18T09:00:00.000Z'));
		stubFetch(films(2));
		renderPage();

		await screen.findByRole('link', { name: 'Film 2' });
		act(() => {
			fireEvent.click(bookmark('Film 2'));
		});

		const [added] = storedWatchlist();
		expect(added).toMatchObject({ filmId: 2, title: 'Film 2', addedAt: '2026-12-18T09:00:00.000Z', genres: ['Drama'], runtime: 100, tone: tone(1) });
		expect(queuedBookmark('Film 2')).toBeTruthy();
	});

	it('saves a film marked watched from the eye, with the film\'s details', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-12-18T09:00:00.000Z'));
		stubFetch(films(2));
		renderPage();

		await screen.findByRole('link', { name: 'Film 1' });
		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Mark Film 1 as watched' }));
		});

		const [watched] = storedWatchlist();
		expect(watched).toMatchObject({ filmId: 1, title: 'Film 1', genres: ['Drama'], runtime: 100, tone: tone(1) });
		expect(watched.watchedAt).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Mark Film 1 as unwatched' })).toBeTruthy();
	});

	it('leaves the stored watchlist alone while filtering, searching and loading scores and providers, and an add changes only that film', async () => {
		const own = [ownEntry(100), ownEntry(101, { watchedAt: '2025-07-01T00:00:00.000Z' })];
		seedOwnWatchlist(own);
		const before = window.localStorage.getItem(WATCHLIST_KEY);
		window.localStorage.setItem('cineflux:user-region-v1', JSON.stringify({ country: 'AU', timestamp: Date.now() }));
		stubFetch(films(8, filmId => (filmId === 8 ? { tone: undefined } : {})), url => {
			if (url === '/api/film/8/tone') return json({ tone: tone(-1) });
			if (url.startsWith(`/api/shared/${SHARE_ID}/providers`)) return json({ films: { 1: [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }] } });
			if (url.includes('/watch-providers')) return json({ flatrate: [] });
			return undefined;
		});
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		openFilters();
		act(() => {
			fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: /Fast paced/ })[0]);
		});
		fireEvent.change(screen.getByRole('textbox', { name: 'Search watchlist' }), { target: { value: 'Film' } });
		await waitFor(() => expect(fetchedUrls()).toContain('/api/film/8/watch-providers?region=AU'));
		await waitFor(() => expect(fetchedUrls()).toContain('/api/film/8/tone'));

		expect(window.localStorage.getItem(WATCHLIST_KEY)).toBe(before);

		act(() => {
			fireEvent.click(bookmark('Film 3'));
		});

		const after = storedWatchlist();
		expect(after.slice(0, 2)).toEqual(own);
		expect(after).toHaveLength(3);
		expect(after[2].filmId).toBe(3);
	});
});

describe('SharedWatchlistHome scores and providers', () => {
	it('requests missing scores one at a time, once each, and a score moves its film out of the unscored group', async () => {
		const pending = new Map<string, (response: Response) => void>();
		stubFetch(films(8, filmId => (filmId >= 7 ? { tone: undefined } : {})), url => {
			if (!url.endsWith('/tone')) return undefined;
			return new Promise<Response>(resolve => pending.set(url, resolve));
		});
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		act(() => {
			fireEvent.click(screen.getAllByRole('button', { name: /Fast paced/ })[0]);
		});
		expect(await screen.findByText('2 films without a mood score')).toBeTruthy();
		await waitFor(() => expect(fetchedUrls().filter(url => url.endsWith('/tone'))).toEqual(['/api/film/7/tone']));

		await act(async () => {
			pending.get('/api/film/7/tone')!(json({ tone: tone(1) }));
		});
		await waitFor(() => expect(fetchedUrls().filter(url => url.endsWith('/tone'))).toEqual(['/api/film/7/tone', '/api/film/8/tone']));
		expect(await screen.findByText('1 film without a mood score')).toBeTruthy();
	});

	it('doesn\'t ask for a location until the filters dialog is opened', async () => {
		const getCurrentPosition = vi.fn();
		vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
		stubFetch(films(6));
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		expect(getCurrentPosition).not.toHaveBeenCalled();
		expect(fetchedUrls().some(url => url.includes('providers'))).toBe(false);

		openFilters();

		await waitFor(() => expect(getCurrentPosition).toHaveBeenCalled());
	});

	it('looks up only the films the sharer\'s saved providers don\'t cover, one at a time', async () => {
		window.localStorage.setItem('cineflux:user-region-v1', JSON.stringify({ country: 'AU', timestamp: Date.now() }));
		const pending = new Map<string, (response: Response) => void>();
		stubFetch(films(8), url => {
			if (url === `/api/shared/${SHARE_ID}/providers?region=AU`) {
				return json({ films: Object.fromEntries([1, 2, 3, 4, 5, 6].map(filmId => [filmId, []])) });
			}
			if (url.includes('/watch-providers')) return new Promise<Response>(resolve => pending.set(url, resolve));
			return undefined;
		});
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		openFilters();

		const lookups = () => fetchedUrls().filter(url => url.includes('/watch-providers'));
		await waitFor(() => expect(lookups()).toEqual(['/api/film/7/watch-providers?region=AU']));
		await act(async () => {
			pending.get('/api/film/7/watch-providers?region=AU')!(json({ flatrate: [] }));
		});
		await waitFor(() => expect(lookups()).toEqual([
			'/api/film/7/watch-providers?region=AU',
			'/api/film/8/watch-providers?region=AU',
		]));
	});

	it('looks up every film itself when the sharer\'s saved providers can\'t be loaded', async () => {
		window.localStorage.setItem('cineflux:user-region-v1', JSON.stringify({ country: 'AU', timestamp: Date.now() }));
		stubFetch(films(6), url => {
			if (url.startsWith(`/api/shared/${SHARE_ID}/providers`)) return json({ error: 'down' }, 500);
			if (url.includes('/watch-providers')) return json({ flatrate: [] });
			return undefined;
		});
		renderPage();

		await screen.findByRole('heading', { name: 'What to watch?' });
		openFilters();

		await waitFor(() => expect(fetchedUrls().filter(url => url.includes('/watch-providers'))).toHaveLength(6));
	});
});

describe('SharedWatchlistHome upvotes', () => {
	const upvotesUrl = `/api/shared/${SHARE_ID}/upvotes`;
	const withUpvotes = (films: Record<number, { count: number; mine: boolean }>): Responder => url => {
		if (url === upvotesUrl) return json({ films });
		if (url.startsWith(`${upvotesUrl}/`)) return json({ count: 1, mine: true });
		return undefined;
	};

	it('shows a signed-out visitor the counts on toggles, grouped by upvotes', async () => {
		stubFetch(films(8), withUpvotes({ 4: { count: 3, mine: false }, 6: { count: 1, mine: false } }));
		renderPage();

		const upvoted = await screen.findByRole('region', { name: /Upvoted/ });
		expect(within(upvoted).getAllByRole('link').map(link => link.getAttribute('aria-label'))).toEqual(['Film 4', 'Film 6']);
		expect(screen.getByRole('button', { name: 'Upvote Film 4, 3 upvotes', pressed: false })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Upvote Film 1', pressed: false })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Upvoted first' }).getAttribute('aria-pressed')).toBe('true');
	});

	it('lets a signed-in visitor upvote on the sharer\'s list, leaving their own watchlist alone', async () => {
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token-1' };
		stubFetch(films(3), withUpvotes({}));
		renderPage();

		const toggle = await screen.findByRole('button', { name: 'Upvote Film 2' });
		act(() => {
			fireEvent.click(toggle);
		});

		await screen.findByRole('button', { name: 'Upvote Film 2, 1 upvote', pressed: true });
		const [, init] = fetchMock.mock.calls.find(([url]) => String(url) === `${upvotesUrl}/2`)!;
		expect((init as RequestInit).method).toBe('PUT');
		expect(storedWatchlist()).toEqual([]);
	});

	const page = () => (
		<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
			<SharedWatchlistHome shareId={SHARE_ID} />
		</SWRConfig>
	);
	const upvoteRequests = () => fetchMock.mock.calls
		.filter(([url]) => String(url).startsWith(`${upvotesUrl}/`))
		.map(([url, init]) => `${(init as RequestInit | undefined)?.method} ${url}`);

	// The account's own upvotes, as the server has them once signed in.
	// Only PUTs are made here, so any request for a film upvotes it.
	const accountUpvotes = (mineOnAccount: Record<number, { count: number; mine: boolean }>): Responder => {
		const onAccount = { ...mineOnAccount };
		return url => {
			if (url === upvotesUrl) return json({ films: auth.isAuthenticated ? onAccount : {} });
			if (!url.startsWith(`${upvotesUrl}/`)) return undefined;
			const filmId = Number(url.slice(upvotesUrl.length + 1));
			onAccount[filmId] = { count: 1, mine: true };
			return json(onAccount[filmId]);
		};
	};

	const signInFromPrompt = async (rerender: (ui: React.ReactElement) => void) => {
		signIn.mockResolvedValueOnce('signedIn');
		await act(async () => {
			fireEvent.click(within(screen.getByRole('dialog', { name: 'Sign in to upvote' })).getByRole('button', { name: 'Continue with Google' }));
		});
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token-1' };
		await act(async () => rerender(page()));
	};

	it('asks a signed-out visitor to sign in, naming the list, and upvotes once they have', async () => {
		stubFetch(json({ name: 'Sam’s watchlist', films: films(3) }), accountUpvotes({}));
		const { rerender } = render(page());

		fireEvent.click(await screen.findByRole('button', { name: 'Upvote Film 2' }));

		const prompt = screen.getByRole('dialog', { name: 'Sign in to upvote' });
		expect(prompt.textContent).toContain('Your upvote will count on Sam’s watchlist.');
		expect(upvoteRequests()).toEqual([]);
		expect(screen.getByRole('button', { name: 'Upvote Film 2', pressed: false })).toBeTruthy();

		await signInFromPrompt(rerender);

		await screen.findByRole('button', { name: 'Upvote Film 2, 1 upvote', pressed: true });
		expect(upvoteRequests()).toEqual([`PUT ${upvotesUrl}/2`]);
		expect(screen.queryByRole('dialog', { name: 'Sign in to upvote' })).toBeNull();
	});

	it('says "this watchlist" when the list has no name', async () => {
		stubFetch(films(3), accountUpvotes({}));
		render(page());

		fireEvent.click(await screen.findByRole('button', { name: 'Upvote Film 2' }));

		expect(screen.getByRole('dialog', { name: 'Sign in to upvote' }).textContent).toContain('Your upvote will count on this watchlist.');
	});

	it('keeps an upvote the account already had, rather than taking it away', async () => {
		stubFetch(films(3), accountUpvotes({ 2: { count: 1, mine: true } }));
		const { rerender } = render(page());
		fireEvent.click(await screen.findByRole('button', { name: 'Upvote Film 2' }));

		await signInFromPrompt(rerender);

		await waitFor(() => expect(upvoteRequests()).toEqual([`PUT ${upvotesUrl}/2`]));
		await screen.findByRole('button', { name: 'Upvote Film 2, 1 upvote', pressed: true });
	});
});
