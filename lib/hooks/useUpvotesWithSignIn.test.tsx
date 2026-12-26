import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { __resetWatchlistForTests, addToWatchlist, type WatchlistEntry } from '@/lib/watchlist';
import { __resetSyncedAccessTokenForTests } from '@/lib/watchlist/signInSync';
import { __resetSavedUpvotesForTests } from './useUpvotes';
import { useOwnUpvotesWithSignIn } from './useUpvotesWithSignIn';

const auth = vi.hoisted(() => ({
	isAuthenticated: false,
	isLoading: false,
	isRestoring: false,
	user: null as { access_token: string } | null,
}));

vi.mock('@/lib/cognito/client', async () => {
	const { fakeAuthClient } = await import('@/lib/cognito/client.fake');
	return fakeAuthClient(auth);
});

const entry = (filmId: number, extra: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...extra,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let accountEntries: WatchlistEntry[];
let fetchMock: ReturnType<typeof vi.fn>;
const writes = () => fetchMock.mock.calls
	.filter(([url, init]) => String(url).startsWith('/api/upvotes/') && init?.method)
	.map(([url, init]) => `${init.method} ${url}`);

const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

beforeEach(() => {
	auth.isRestoring = false;
	auth.isAuthenticated = false;
	auth.user = null;
	window.localStorage.clear();
	__resetWatchlistForTests();
	__resetSyncedAccessTokenForTests();
	__resetSavedUpvotesForTests();
	accountEntries = [entry(1)];
	fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
		if (url === '/api/watchlist/sync') return json({ entries: accountEntries });
		if (url === '/api/upvotes') return json({ films: {} });
		if (init?.method === 'PUT') return json({ count: 1, mine: true });
		return json({ count: 0, mine: false });
	});
	vi.stubGlobal('fetch', fetchMock);
	addToWatchlist(entry(1));
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const signInFromPrompt = (result: { current: ReturnType<typeof useOwnUpvotesWithSignIn> }, rerender: () => void) => {
	act(() => {
		result.current.prompt!.onSignedIn();
		result.current.prompt!.onClose();
	});
	auth.isAuthenticated = true;
	auth.user = { access_token: 'token' };
	rerender();
};

describe('useOwnUpvotesWithSignIn', () => {
	it('asks a signed-out visitor to sign in, sending nothing', async () => {
		const { result } = renderHook(() => useOwnUpvotesWithSignIn(), { wrapper });

		act(() => {
			result.current.upvotes.toggleUpvote(1);
		});

		expect(result.current.prompt).toMatchObject({ title: 'Sign in to upvote', message: 'Upvotes are saved to your account.' });
		await act(async () => {});
		expect(writes()).toEqual([]);
	});

	it('upvotes once signed in, after the watchlist has synced', async () => {
		const { result, rerender } = renderHook(() => useOwnUpvotesWithSignIn(), { wrapper });
		act(() => {
			result.current.upvotes.toggleUpvote(1);
		});

		signInFromPrompt(result, rerender);

		await waitFor(() => expect(writes()).toEqual(['PUT /api/upvotes/1']));
		const urls = fetchMock.mock.calls.map(([url]) => url);
		expect(urls.indexOf('/api/watchlist/sync')).toBeLessThan(urls.indexOf('/api/upvotes/1'));
		expect(result.current.prompt).toBeNull();
	});

	it('skips the upvote when the account has the film watched', async () => {
		accountEntries = [entry(1, { watchedAt: '2026-02-01T00:00:00.000Z' })];
		const { result, rerender } = renderHook(() => useOwnUpvotesWithSignIn(), { wrapper });
		act(() => {
			result.current.upvotes.toggleUpvote(1);
		});

		signInFromPrompt(result, rerender);

		await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === '/api/watchlist/sync')).toBe(true));
		await act(async () => {});
		expect(writes()).toEqual([]);
	});

	it('holds a press while the sign-in restores, then toggles as normal', async () => {
		// Shown from the last visit while the sign-in restores: already upvoted.
		window.localStorage.setItem('cineflux:upvotes', JSON.stringify({ '': { 1: { count: 1, mine: true } } }));
		auth.isRestoring = true;
		const { result, rerender } = renderHook(() => useOwnUpvotesWithSignIn(), { wrapper });

		act(() => {
			result.current.upvotes.toggleUpvote(1);
		});
		expect(result.current.prompt).toBeNull();
		await act(async () => {});
		expect(writes()).toEqual([]);

		auth.isRestoring = false;
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token' };
		rerender();

		await waitFor(() => expect(writes()).toEqual(['DELETE /api/upvotes/1']));
		expect(result.current.prompt).toBeNull();
	});

	it('toggles straight away when signed in', async () => {
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token' };
		const { result } = renderHook(() => useOwnUpvotesWithSignIn(), { wrapper });

		await act(() => result.current.upvotes.toggleUpvote(1));

		expect(writes()).toEqual(['PUT /api/upvotes/1']);
		expect(result.current.prompt).toBeNull();
	});
});
