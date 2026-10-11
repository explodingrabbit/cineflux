import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { usePopularFilms } from './usePopularFilms';

const FILMS = [
	{ id: 1, title: 'The Odyssey', poster_path: '/odyssey.jpg' },
	{ id: 2, title: 'The Fix', poster_path: '/fix.jpg' },
];

const fetchMock = vi.fn();

// A fresh SWR cache per test, so one test's fetched films never leak into
// the next.
const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

beforeEach(() => {
	fetchMock.mockReset();
	fetchMock.mockImplementation(async () => new Response(JSON.stringify({ results: FILMS })));
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('usePopularFilms', () => {
	it("doesn't fetch while disabled", () => {
		const { result } = renderHook(() => usePopularFilms(false), { wrapper });

		expect(fetchMock).not.toHaveBeenCalled();
		expect(result.current.films).toEqual([]);
	});

	it('returns the popular films once fetched', async () => {
		const { result } = renderHook(() => usePopularFilms(true), { wrapper });

		await waitFor(() => expect(result.current.films).toEqual(FILMS));
		expect(fetchMock).toHaveBeenCalledWith('/api/film/popular');
		expect(result.current.isLoading).toBe(false);
	});

	it('shares one request between callers', async () => {
		const { result } = renderHook(() => [usePopularFilms(true), usePopularFilms(true)], { wrapper });

		await waitFor(() => expect(result.current[1].films).toEqual(FILMS));
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('reports a failed request as an error with no films', async () => {
		fetchMock.mockImplementation(async () => new Response('', { status: 500 }));
		const { result } = renderHook(() => usePopularFilms(true), { wrapper });

		await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
		expect(result.current.films).toEqual([]);
	});
});
