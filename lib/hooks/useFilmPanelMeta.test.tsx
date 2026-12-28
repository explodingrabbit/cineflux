import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { useFilmPanelMeta } from './useFilmPanelMeta';

const fetchMock = vi.fn();

// The details preload is shared app-wide and remembered across tests, so
// it's swapped for a plain fetch of the film here.
vi.mock('./useFilmDetails', () => ({
	preloadFilmDetails: async (filmId: string) => {
		const response = await fetch(`/api/film/${filmId}`);
		if (!response.ok) throw new Error('Failed to fetch film details');
		return { film: await response.json() };
	},
}));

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
	genres: [{ id: 80, name: 'Crime' }, { id: 18, name: 'Drama' }],
	overview: 'A safecracker takes one last job.',
	...overrides,
});

const respondWith = (body: unknown, status = 200) => {
	fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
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
		expect(result.current).toEqual({
			meta: { genres: ['Crime', 'Drama'], overview: 'A safecracker takes one last job.' },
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

	it('leaves out a synopsis TMDB has only blank text for', async () => {
		respondWith(details({ overview: '   ' }));
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.meta).not.toBeNull());

		expect(result.current.meta).toEqual({ genres: ['Crime', 'Drama'], overview: null });
	});

	it('keeps the synopsis when the film has no genres', async () => {
		respondWith(details({ genres: [] }));
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(result.current.meta).not.toBeNull());

		expect(result.current.meta).toEqual({ genres: [], overview: 'A safecracker takes one last job.' });
	});

	it('returns no meta when TMDB has nothing to show', async () => {
		respondWith(details({ genres: [], overview: '' }));
		const { result } = renderHook(() => useFilmPanelMeta(42), { wrapper });

		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		expect(result.current.meta).toBeNull();
	});

	it('stops loading and shows nothing when the fetch fails', async () => {
		respondWith({}, 500);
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
		expect(result.current.meta?.genres).toEqual(['Crime', 'Drama']);

		await act(pastHoverDelay);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
