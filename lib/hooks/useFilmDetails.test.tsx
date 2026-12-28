import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { useFilmDetails } from './useFilmDetails';

vi.mock('./useUserRegion', () => ({ useUserRegion: () => ({ region: 'AU', loading: false }) }));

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
