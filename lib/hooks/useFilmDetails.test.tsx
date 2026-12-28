import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { preloadFilmDetails, useFilmDetails } from './useFilmDetails';

vi.mock('./useUserRegion', () => ({ useUserRegion: () => ({ region: 'AU', loading: false }), readCachedRegion: () => 'AU' }));

const RESPONSES: Record<string, unknown> = {
	'/api/film/593': { id: 593, title: 'Solaris' },
	'/api/film/593/credits': { crew: [{ name: 'Andrei Tarkovsky', job: 'Director' }, { name: 'Vadim Yusov', job: 'Director of Photography' }] },
	'/api/film/593/watch-providers?region=AU': { link: 'https://example.com/watch' },
	'/api/film/593/tone': { tone: { energy: -2 } },
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
	fetchMock = vi.fn(async (url: string) => {
		if (!(url in RESPONSES)) return new Response('{}', { status: 404 });
		return new Response(JSON.stringify(RESPONSES[url]));
	});
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

describe('useFilmDetails', () => {
	it('loads the film, its directors, its providers for the region and its tone', async () => {
		const { result } = renderHook(() => useFilmDetails('593'), { wrapper });

		await waitFor(() => expect(result.current.tone).not.toBeNull());
		await waitFor(() => expect(result.current.watchProviders).toBeTruthy());
		expect(result.current.film?.title).toBe('Solaris');
		expect(result.current.directors.map(director => director.name)).toEqual(['Andrei Tarkovsky']);
		expect(result.current.region).toBe('AU');
	});

	it('never asks for the film\'s suggestions, lineage or people', async () => {
		const { result } = renderHook(() => useFilmDetails('593'), { wrapper });

		await waitFor(() => expect(result.current.tone).not.toBeNull());
		const urls = fetchMock.mock.calls.map(([url]) => String(url));
		expect(urls.some(url => /paths|lineage|people/.test(url))).toBe(false);
	});

	it('fetches nothing without a film', () => {
		renderHook(() => useFilmDetails(null), { wrapper });

		expect(fetchMock).not.toHaveBeenCalled();
	});
});

// SWR remembers preloads app-wide, so each test preloads a film of its own.
describe('preloadFilmDetails', () => {
	const fetchedUrls = () => fetchMock.mock.calls.map(([url]) => String(url)).sort();

	it('starts on the details, the region\'s providers and the tone, each once', async () => {
		RESPONSES['/api/film/700'] = { id: 700, title: 'Mirror' };
		RESPONSES['/api/film/700/credits'] = { crew: [] };

		const first = preloadFilmDetails('700');
		const second = preloadFilmDetails('700');

		expect(second).toBe(first);
		expect((await first).film.title).toBe('Mirror');
		expect(fetchedUrls()).toEqual([
			'/api/film/700',
			'/api/film/700/credits',
			'/api/film/700/tone',
			'/api/film/700/watch-providers?region=AU',
		]);
	});

	it('leaves the tone out when asked to', async () => {
		RESPONSES['/api/film/701'] = { id: 701, title: 'Stalker' };
		RESPONSES['/api/film/701/credits'] = { crew: [] };

		await preloadFilmDetails('701', { tone: false });

		expect(fetchedUrls()).not.toContain('/api/film/701/tone');
	});

	it('hands what it loaded to the details hook, without fetching again', async () => {
		RESPONSES['/api/film/702'] = { id: 702, title: 'Nostalghia' };
		RESPONSES['/api/film/702/credits'] = { crew: [] };
		await preloadFilmDetails('702');
		fetchMock.mockClear();

		const { result } = renderHook(() => useFilmDetails('702'), { wrapper });

		await waitFor(() => expect(result.current.film?.title).toBe('Nostalghia'));
		expect(fetchedUrls().filter(url => url === '/api/film/702')).toEqual([]);
	});
});
