import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { useFilmPanelMeta } from './useFilmPanelMeta';

const fetchMock = vi.fn();

// A fresh SWR cache per test, so one test's fetched film never leaks into
// the next.
const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

const stubPointer = (hoverCapable: boolean) => {
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: hoverCapable,
		media: query,
		onchange: null,
		addEventListener: () => {},
		removeEventListener: () => {},
		addListener: () => {},
		removeListener: () => {},
		dispatchEvent: () => false,
	}));
};

const details = (overrides: Record<string, unknown> = {}) => ({
	vote_average: 7.2,
	vote_count: 1400,
	runtime: 123,
	genres: [{ id: 80, name: 'Crime' }, { id: 18, name: 'Drama' }],
	tagline: 'One last score',
	...overrides,
});

const credits = (directors: string[] = ['Michael Mann']) => ({
	cast: [],
	crew: [...directors.map(name => ({ job: 'Director', name })), { job: 'Writer', name: 'Someone Else' }],
});

type Responses = { filmStatus?: number; credits?: unknown; creditsStatus?: number };

const respondWith = (film: unknown, { filmStatus = 200, credits: creditsBody = credits(), creditsStatus = 200 }: Responses = {}) => {
	fetchMock.mockImplementation(async (url: string) =>
		url.endsWith('/credits')
			? new Response(JSON.stringify(creditsBody), { status: creditsStatus })
			: new Response(JSON.stringify(film), { status: filmStatus })
	);
};

// Longer than the hover delay, for asserting that nothing was fetched.
const pastHoverDelay = () => new Promise(resolve => setTimeout(resolve, 300));

beforeEach(() => {
	fetchMock.mockReset();
	respondWith(details());
	vi.stubGlobal('fetch', fetchMock);
	stubPointer(true);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('useFilmPanelMeta', () => {
	it("doesn't fetch, or report loading, without a hover-capable pointer", async () => {
		stubPointer(false);
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await pastHoverDelay();

		expect(fetchMock).not.toHaveBeenCalled();
		expect(result.current).toEqual({ meta: null, isLoading: false });
	});

	it('reports loading straight away, then returns the details once the hover delay passes', async () => {
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.isLoading).toBe(true));
		expect(fetchMock).not.toHaveBeenCalled();

		await waitFor(() => expect(result.current.meta).not.toBeNull());
		expect(fetchMock).toHaveBeenCalledWith('/api/film/42');
		expect(fetchMock).toHaveBeenCalledWith('/api/film/42/credits');
		expect(result.current).toEqual({
			meta: {
				rating: 7.2,
				voteCount: 1400,
				runtime: 123,
				genres: ['Crime', 'Drama'],
				credit: 'Directed by Michael Mann',
				tagline: 'One last score',
			},
			isLoading: false,
		});
	});

	it("doesn't fetch when the pointer moves on before the hover delay", async () => {
		const { rerender } = renderHook(({ id }: { id: number | null }) => useFilmPanelMeta(id), {
			wrapper,
			initialProps: { id: 42 as number | null },
		});

		rerender({ id: 7 });
		rerender({ id: null });
		await pastHoverDelay();

		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("leaves out the rating and runtime TMDB has no real value for", async () => {
		respondWith(details({ vote_average: 0, vote_count: 0, runtime: 0, genres: [{ id: 80, name: 'Crime' }] }));
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.meta).not.toBeNull());

		expect(result.current.meta).toMatchObject({ rating: null, voteCount: 0, runtime: null, genres: ['Crime'] });
	});

	it('names every director, and leaves out a blank tagline', async () => {
		respondWith(details({ tagline: '' }), { credits: credits(['Joel Coen', 'Ethan Coen']) });
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.meta).not.toBeNull());

		expect(result.current.meta?.credit).toBe('Directed by Joel Coen, Ethan Coen');
		expect(result.current.meta?.tagline).toBeNull();
	});

	it('keeps the rest of the details when only the credits fail', async () => {
		respondWith(details(), { creditsStatus: 500 });
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.meta).not.toBeNull());

		expect(result.current.meta?.credit).toBeNull();
		expect(result.current.meta?.runtime).toBe(123);
	});

	it('returns no meta when TMDB has nothing to show', async () => {
		respondWith(details({ vote_average: 0, vote_count: 0, runtime: 0, genres: [], tagline: '' }), {
			credits: { cast: [], crew: [] },
		});
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		expect(result.current.meta).toBeNull();
	});

	it('stops loading and shows nothing when the fetch fails', async () => {
		respondWith({}, { filmStatus: 500 });
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		expect(result.current.meta).toBeNull();
	});

	it('shows an already-fetched film immediately, without fetching again', async () => {
		const { result, rerender } = renderHook(({ id }: { id: number | null }) => useFilmPanelMeta(id), {
			wrapper,
			initialProps: { id: 42 as number | null },
		});
		await waitFor(() => expect(result.current.meta).not.toBeNull());

		rerender({ id: null });
		rerender({ id: 42 });

		expect(result.current.isLoading).toBe(false);
		expect(result.current.meta?.runtime).toBe(123);

		await act(pastHoverDelay);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
