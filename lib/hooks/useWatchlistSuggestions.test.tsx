import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { readCachedFilmPaths, readSavedSuggestionRow, writeCachedFilmPaths } from '@/lib/cache/browser';
import type { FilmSuggestions, RecommendedFilm } from '@/lib/suggestions/types';
import type { WatchlistEntry, WatchStatus } from '@/lib/watchlist';
import { localDayKey } from '@/lib/suggestions/watchlist-suggestions';
import { useWatchlistSuggestions } from './useWatchlistSuggestions';

const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: `2026-01-0${filmId}T00:00:00.000Z`,
	...overrides,
});

const watchlist = [
	entry(1, { watchedAt: '2026-02-01T00:00:00.000Z' }),
	entry(2),
	entry(3),
];

// Each seed's thematic suggestions name a film titled after the seed, so a
// resolved suggestion shows which seed it came from.
const themed = (seedId: number, titles = [`Theme of ${seedId}`]): FilmSuggestions => ({
	movie: `Film ${seedId}`,
	groups: [{
		category: 'thematic',
		dimension: 'plot',
		title: 'Plot',
		explanation: '',
		films: titles.map(title => ({ title, release_year: '1990', reason: '' })),
	}],
});

const searchId = (title: string) => 9000 + [...title].reduce((sum, char) => sum + char.charCodeAt(0), 0);

const recommended = (id: number): RecommendedFilm => ({
	id,
	title: `Rec ${id}`,
	release_year: '1995',
	poster_path: `/r${id}.jpg`,
	vote_average: 7,
	vote_count: 1000,
});

type Routes = {
	serverSaved?: Record<string, FilmSuggestions>;
	cachedPathsFails?: boolean;
	paths?: (filmId: string) => Promise<Response>;
	searchResult?: (title: string) => object | undefined;
	failAll?: boolean;
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn();

const route = (routes: Routes = {}) => {
	fetchMock.mockImplementation(async (input: string) => {
		const url = new URL(input, 'http://localhost');
		if (routes.failAll) throw new Error('offline');
		if (url.pathname === '/api/film/cached-paths') {
			if (routes.cachedPathsFails) return json({ error: 'down' }, 500);
			const ids = url.searchParams.get('ids')!.split(',');
			const saved = routes.serverSaved ?? {};
			return json({ films: Object.fromEntries(ids.filter(id => saved[id]).map(id => [id, saved[id]])) });
		}
		const paths = url.pathname.match(/^\/api\/film\/(\d+)\/paths$/);
		if (paths) return routes.paths ? routes.paths(paths[1]) : json(themed(Number(paths[1])));
		const recs = url.pathname.match(/^\/api\/film\/(\d+)\/recommendations$/);
		if (recs) {
			const filmId = Number(recs[1]);
			return json({ filmId, films: [recommended(filmId * 100)] });
		}
		if (url.pathname === '/api/film/search') {
			const title = url.searchParams.get('q')!;
			const result = routes.searchResult
				? routes.searchResult(title)
				: { adult: false, id: searchId(title), title, poster_path: '/p.jpg', release_date: '1990-01-01', vote_average: 7, vote_count: 500 };
			return json({ results: result ? [result] : [] });
		}
		throw new Error(`Unrouted ${input}`);
	});
};

const requests = (pattern: RegExp) => fetchMock.mock.calls.map(([url]) => url as string).filter(url => pattern.test(url));

const renderSuggestions = (list: WatchlistEntry[] = watchlist, watchedThisVisit: ReadonlySet<number> = new Set()) =>
	renderHook(
		({ list, watchedThisVisit }) => useWatchlistSuggestions(list, true, vi.fn(), watchedThisVisit),
		{ wrapper, initialProps: { list, watchedThisVisit } }
	);

beforeEach(() => {
	// Seeds are a daily random sample, so the date is pinned to keep their order fixed.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 10, 8, 12));
	localStorage.clear();
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
	vi.spyOn(console, 'info').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('useWatchlistSuggestions', () => {
	it('reads seeds saved in the browser without asking the server', async () => {
		for (const { filmId } of watchlist) writeCachedFilmPaths(String(filmId), themed(filmId));
		route();

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.suggestions).toHaveLength(3));
		expect(requests(/cached-paths/)).toHaveLength(0);
		expect(requests(/\/paths$/)).toHaveLength(0);
	});

	it('reads seeds saved on the server once, and copies them into the browser cache', async () => {
		route({ serverSaved: { '2': themed(2) } });

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(requests(/cached-paths/)).toEqual(['/api/film/cached-paths?ids=1,3,2']);
		expect(requests(/\/paths$/)).toHaveLength(0);
		expect(readCachedFilmPaths('2')).toEqual(themed(2));
		expect(result.current.suggestions.map(s => s.film.title)).toContain('Theme of 2');
	});

	it('generates for the first seed only, and waits for it before showing anything', async () => {
		let finishGeneration!: () => void;
		route({
			paths: filmId => new Promise(resolve => {
				finishGeneration = () => resolve(json(themed(Number(filmId))));
			}),
		});

		const { result } = renderSuggestions();

		await waitFor(() => expect(requests(/recommendations/)).toHaveLength(2));
		expect(requests(/\/paths$/)).toEqual(['/api/film/1/paths']);
		expect(requests(/recommendations/)).toEqual(['/api/film/3/recommendations', '/api/film/2/recommendations']);
		expect(result.current.isLoading).toBe(true);
		expect(result.current.suggestions).toEqual([]);

		finishGeneration();

		await waitFor(() => expect(result.current.suggestions).toHaveLength(3));
		expect(result.current.suggestions.map(s => s.film.title)).toContain('Theme of 1');
	});

	it('never generates when the saved lookup fails', async () => {
		route({ cachedPathsFails: true });

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(requests(/\/paths$/)).toHaveLength(0);
		expect(requests(/recommendations/)).toHaveLength(3);
		expect(result.current.suggestions).toHaveLength(3);
	});

	it('falls back to recommendations for a seed whose generation fails, without retrying', async () => {
		route({ paths: async () => json({ error: 'nope' }, 500) });

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(requests(/\/paths$/)).toHaveLength(1);
		expect(requests(/recommendations/)).toEqual(expect.arrayContaining(['/api/film/1/recommendations']));
		expect(result.current.suggestions.map(s => s.film.id)).toContain(100);
	});

	it('excludes films already on the watchlist, and never suggests a seed', async () => {
		writeCachedFilmPaths('1', themed(1, ['Listed', 'Seed Two', 'Fresh']));
		writeCachedFilmPaths('2', themed(2));
		writeCachedFilmPaths('3', themed(3));
		const listed = entry(4, { title: 'Listed', year: 1990 });
		route({
			searchResult: title => ({
				adult: false,
				// "Seed Two" resolves to seed 2's own id.
				id: title === 'Seed Two' ? 2 : title === 'Listed' ? 4 : searchId(title),
				title,
				poster_path: '/p.jpg',
				release_date: '1990-01-01',
				vote_average: 7,
				vote_count: 500,
			}),
		});

		const { result } = renderSuggestions([...watchlist, listed]);

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		const ids = result.current.suggestions.map(s => s.film.id);
		expect(ids).not.toContain(2);
		expect(ids).not.toContain(4);
		expect(result.current.suggestions.map(s => s.film.title)).toContain('Fresh');
		expect(requests(/q=Listed/)).toHaveLength(0);
	});

	it('keeps its seeds, and does not refetch, when a seed is marked watched on the page', async () => {
		route({ serverSaved: { '2': themed(2) } });
		const { result, rerender } = renderSuggestions();
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		const seedIds = result.current.seeds.map(s => s.filmId);
		const callCount = fetchMock.mock.calls.length;

		const markedWatched = watchlist.map(e => (e.filmId === 3 ? { ...e, watchedAt: '2026-03-01T00:00:00.000Z' } : e));
		rerender({ list: markedWatched, watchedThisVisit: new Set([3]) });

		expect(result.current.seeds.map(s => s.filmId)).toEqual(seedIds);
		expect(fetchMock.mock.calls.length).toBe(callCount);
	});

	it('resolves to no suggestions, without throwing, when every fetch fails', async () => {
		route({ failAll: true });

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current.suggestions).toEqual([]);
	});
});

describe('the saved daily row', () => {
	const DAY = localDayKey(new Date(2026, 10, 8));
	const savedPaths = () => {
		for (const { filmId } of watchlist) writeCachedFilmPaths(String(filmId), themed(filmId));
		route();
	};

	it('is saved once computed, with its seeds', async () => {
		savedPaths();

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.suggestions).toHaveLength(3));
		expect(readSavedSuggestionRow(DAY)).toEqual({
			day: DAY,
			seeds: result.current.seeds,
			suggestions: result.current.suggestions,
		});
	});

	it('is shown again on the next visit without fetching anything', async () => {
		savedPaths();
		const first = renderSuggestions();
		await waitFor(() => expect(first.result.current.suggestions).toHaveLength(3));
		const shown = first.result.current.suggestions;
		first.unmount();
		fetchMock.mockClear();

		const second = renderSuggestions();

		expect(second.result.current.suggestions).toEqual(shown);
		expect(second.result.current.isLoading).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('drops films now on the watchlist and does not top the row up', async () => {
		savedPaths();
		const first = renderSuggestions();
		await waitFor(() => expect(first.result.current.suggestions).toHaveLength(3));
		const [added, ...rest] = first.result.current.suggestions;
		first.unmount();
		fetchMock.mockClear();

		const second = renderSuggestions([...watchlist, entry(added.film.id, { title: added.film.title })]);

		expect(second.result.current.suggestions.map(s => s.film.id)).toEqual(rest.map(s => s.film.id));
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('is recomputed when a film it was seeded from has left the list', async () => {
		savedPaths();
		const first = renderSuggestions();
		await waitFor(() => expect(first.result.current.suggestions).toHaveLength(3));
		const [removedSeed] = first.result.current.seeds;
		first.unmount();

		const second = renderSuggestions(watchlist.filter(e => e.filmId !== removedSeed.filmId));

		await waitFor(() => expect(second.result.current.isLoading).toBe(false));
		expect(second.result.current.seeds.map(s => s.filmId)).not.toContain(removedSeed.filmId);
		expect(readSavedSuggestionRow(DAY)?.seeds.map(s => s.filmId)).not.toContain(removedSeed.filmId);
	});

	it('is not used on another day', async () => {
		savedPaths();
		const first = renderSuggestions();
		await waitFor(() => expect(first.result.current.suggestions).toHaveLength(3));
		first.unmount();
		vi.setSystemTime(new Date(2026, 10, 9, 12));
		const nextDay = localDayKey(new Date(2026, 10, 9));
		expect(readSavedSuggestionRow(nextDay)).toBeNull();

		const second = renderSuggestions();

		await waitFor(() => expect(readSavedSuggestionRow(nextDay)).not.toBeNull());
		expect(second.result.current.seeds.length).toBeGreaterThan(0);
	});

	it('is not saved when it is empty', async () => {
		route({ failAll: true });

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(readSavedSuggestionRow(DAY)).toBeNull();
	});

	it('is ignored when a stored row is unusable', async () => {
		localStorage.setItem('cineflux:watchlist-suggestions', '{not json');
		savedPaths();

		const { result } = renderSuggestions();

		await waitFor(() => expect(result.current.suggestions).toHaveLength(3));
	});

	it('keeps an added suggestion in its slot for the rest of the visit', async () => {
		savedPaths();
		const first = renderSuggestions();
		await waitFor(() => expect(first.result.current.suggestions).toHaveLength(3));
		first.unmount();
		const second = renderSuggestions();
		const shown = second.result.current.suggestions;
		const added = shown[0].film;

		act(() => second.result.current.onStatusChange(
			{ id: added.id, title: added.title, release_year: added.release_year, poster_path: added.poster_path, reason: '' },
			'toWatch' satisfies WatchStatus
		));
		second.rerender({
			list: [...watchlist, entry(added.id, { title: added.title })],
			watchedThisVisit: new Set(),
		});

		expect(second.result.current.suggestions).toEqual(shown);
	});
});
