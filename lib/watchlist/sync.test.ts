import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { authFetch } from '../api-fetch';
import { useAuth } from '../cognito/client';
import { addToWatchlist, getWatchlist, __resetWatchlistForTests, type WatchlistEntry } from './index';
import {
	syncWatchlistOnSignIn,
	addToWatchlistRemote,
	removeFromWatchlistRemote,
	useSyncedWatchlist,
	__resetSyncedAccessTokenForTests,
} from './sync';

vi.mock('../api-fetch', () => ({ authFetch: vi.fn() }));
vi.mock('../cognito/client', () => ({ useAuth: vi.fn(), onSignOut: vi.fn() }));

const mockedAuthFetch = vi.mocked(authFetch);
const mockedUseAuth = vi.mocked(useAuth);

type AuthState = ReturnType<typeof useAuth>;

const authState = (overrides: Partial<AuthState> = {}): AuthState =>
	({
		isAuthenticated: false,
		user: undefined,
		signOut: vi.fn(),
		...overrides,
	}) as AuthState;

const entry: WatchlistEntry = {
	filmId: 27205,
	title: 'Inception',
	year: 2010,
	posterPath: '/poster.jpg',
	addedAt: '2026-01-01T00:00:00.000Z',
};

const jsonResponse = (body: unknown, ok = true): Response =>
	new Response(JSON.stringify(body), { status: ok ? 200 : 500 });

// setTimeout, not a bare Promise.resolve() chain, so every microtask queued
// by the fetch/json() hops inside syncWatchlistOnSignIn is drained regardless
// of how many awaits deep it is.
const flush = () => act(async () => {
	await new Promise(resolve => setTimeout(resolve, 0));
});

beforeEach(() => {
	__resetWatchlistForTests();
	__resetSyncedAccessTokenForTests();
	window.localStorage.clear();
	mockedAuthFetch.mockReset();
	mockedUseAuth.mockReset();
	mockedUseAuth.mockReturnValue(authState());
});

afterEach(() => {
	cleanup();
});

describe('sign-out registration', () => {
	// A plain static import wouldn't reliably observe a module-top-level call
	// made against a vi.mock'd dependency (the mock isn't "live" yet at that
	// point in module evaluation) — resetting the module registry and
	// re-importing dynamically inside the test sidesteps that, at the cost of
	// this getting its own independent copy of sync.ts's module state
	// (harmless here, since this test doesn't touch that state).
	it('registers clearWatchlist to run on every sign-out', async () => {
		vi.resetModules();
		// resetModules gives a fresh copy of every module in the graph, not
		// just cognito/client — clearWatchlist has to come from that same
		// fresh copy of './index', or it won't reference-match what sync.ts's
		// own fresh import of it actually registered.
		const { onSignOut: freshOnSignOut } = await import('../cognito/client');
		const { clearWatchlist: freshClearWatchlist } = await import('./index');
		await import('./sync');
		expect(vi.mocked(freshOnSignOut)).toHaveBeenCalledWith(freshClearWatchlist);
	});
});

describe('syncWatchlistOnSignIn', () => {
	it('posts the current local watchlist', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');

		expect(mockedAuthFetch).toHaveBeenCalledWith('/api/watchlist/sync', 'token-123', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ entries: [entry] }),
		});
	});

	it('replaces the local watchlist with the response entries on success', async () => {
		const merged = [entry, { ...entry, filmId: 603, title: 'The Matrix' }];
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: merged }));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual(merged);
	});

	it('leaves the local watchlist unchanged on a non-ok response', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }, false));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual([entry]);
	});

	it('leaves the local watchlist unchanged when the response body has no entries array', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok' }));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual([entry]);
	});

	it('fails open when authFetch rejects', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(syncWatchlistOnSignIn('token-123')).resolves.toBeUndefined();
		expect(getWatchlist()).toEqual([entry]);
	});
});

describe('addToWatchlistRemote', () => {
	it('PUTs the entry fields (without filmId) to /api/watchlist/<filmId>', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await addToWatchlistRemote('token-123', entry);

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
			}),
		});
	});

	it('swallows a rejection from authFetch', async () => {
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(addToWatchlistRemote('token-123', entry)).resolves.toBeUndefined();
	});
});

describe('removeFromWatchlistRemote', () => {
	it('DELETEs /api/watchlist/<filmId> with no body', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await removeFromWatchlistRemote('token-123', entry.filmId);

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'DELETE',
		});
	});

	it('swallows a rejection from authFetch', async () => {
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(removeFromWatchlistRemote('token-123', entry.filmId)).resolves.toBeUndefined();
	});
});

describe('syncWatchlistOnSignIn dedup', () => {
	it('only makes one request when called twice with the same token', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');
		await syncWatchlistOnSignIn('token-123');

		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);
	});

	it('makes a fresh request for a different token', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');
		await syncWatchlistOnSignIn('token-456');

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
	});

	it('allows a retry with the same token after a non-ok response', async () => {
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ entries: [] }, false));
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');
		await syncWatchlistOnSignIn('token-123');

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
	});

	it('allows a retry with the same token after authFetch rejects', async () => {
		mockedAuthFetch.mockRejectedValueOnce(new Error('offline'));
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');
		await syncWatchlistOnSignIn('token-123');

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
	});
});

describe('useSyncedWatchlist', () => {
	it('syncs once on mount for an already-authenticated (restored) session', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
		mockedUseAuth.mockReturnValue(
			authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
		);

		renderHook(() => useSyncedWatchlist());

		await act(async () => {});

		expect(mockedAuthFetch).toHaveBeenCalledWith('/api/watchlist/sync', 'token-123', expect.anything());
	});

	it('does not sync on mount when signed out', async () => {
		renderHook(() => useSyncedWatchlist());

		await act(async () => {});

		expect(mockedAuthFetch).not.toHaveBeenCalled();
	});

	it('does not re-sync on re-render with the same authenticated user', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
		mockedUseAuth.mockReturnValue(
			authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
		);

		const { rerender } = renderHook(() => useSyncedWatchlist());
		await act(async () => {});
		rerender();
		await act(async () => {});

		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);
	});

	it('addToWatchlist pushes to the remote when authenticated', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
		mockedUseAuth.mockReturnValue(
			authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
		);

		const { result } = renderHook(() => useSyncedWatchlist());
		await act(async () => {});
		mockedAuthFetch.mockClear();

		await act(async () => {
			result.current.addToWatchlist(entry);
		});

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', expect.objectContaining({ method: 'PUT' }));
	});

	it('addToWatchlist does not touch the network when signed out', async () => {
		const { result } = renderHook(() => useSyncedWatchlist());

		act(() => {
			result.current.addToWatchlist(entry);
		});

		expect(mockedAuthFetch).not.toHaveBeenCalled();
		expect(getWatchlist()).toEqual([entry]);
	});

	describe('isLoading', () => {
		it('is true while auth is still resolving', () => {
			mockedUseAuth.mockReturnValue(authState({ isLoading: true }));

			const { result } = renderHook(() => useSyncedWatchlist());

			expect(result.current.isLoading).toBe(true);
		});

		it('is false once auth resolves signed-out with nothing to sync', () => {
			mockedUseAuth.mockReturnValue(authState({ isLoading: false, isAuthenticated: false }));

			const { result } = renderHook(() => useSyncedWatchlist());

			expect(result.current.isLoading).toBe(false);
		});

		it('is true while the restore sync is in flight, then false once it settles', async () => {
			let resolveFetch!: (res: Response) => void;
			mockedAuthFetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
			mockedUseAuth.mockReturnValue(
				authState({ isLoading: false, isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);

			const { result } = renderHook(() => useSyncedWatchlist());
			await flush();

			expect(result.current.isLoading).toBe(true);

			resolveFetch(jsonResponse({ entries: [] }));
			await flush();

			expect(result.current.isLoading).toBe(false);
		});

		it('is shared across every mounted instance, not just the one that fired the request', async () => {
			let resolveFetch!: (res: Response) => void;
			mockedAuthFetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
			mockedUseAuth.mockReturnValue(
				authState({ isLoading: false, isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);

			const a = renderHook(() => useSyncedWatchlist());
			await flush();
			const b = renderHook(() => useSyncedWatchlist());
			await flush();

			expect(mockedAuthFetch).toHaveBeenCalledTimes(1);
			expect(a.result.current.isLoading).toBe(true);
			expect(b.result.current.isLoading).toBe(true);

			resolveFetch(jsonResponse({ entries: [] }));
			await flush();

			expect(a.result.current.isLoading).toBe(false);
			expect(b.result.current.isLoading).toBe(false);
		});
	});

	describe('markWatched / markUnwatched', () => {
		it('markWatched sets watchedAt locally and does not touch the network when signed out', async () => {
			addToWatchlist(entry);
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.markWatched(entry.filmId);
			});

			expect(mockedAuthFetch).not.toHaveBeenCalled();
			expect(getWatchlist()[0].watchedAt).toBeTruthy();
		});

		it('markWatched pushes the updated entry (including watchedAt) to the remote when authenticated', async () => {
			mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
			mockedUseAuth.mockReturnValue(
				authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);

			const { result } = renderHook(() => useSyncedWatchlist());
			await act(async () => {});
			mockedAuthFetch.mockClear();

			// Added after the mount-time restore sync (which replaces local
			// state with the mocked — empty — remote response) so it isn't
			// wiped out before markWatched runs.
			await act(async () => {
				result.current.addToWatchlist(entry);
			});
			mockedAuthFetch.mockClear();

			await act(async () => {
				result.current.markWatched(entry.filmId);
			});

			const watchedAt = getWatchlist()[0].watchedAt;
			expect(watchedAt).toBeTruthy();
			expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: entry.title,
					year: entry.year,
					posterPath: entry.posterPath,
					addedAt: entry.addedAt,
					watchedAt,
				}),
			});
		});

		it('markWatched is a no-op (no network call) for a filmId not on the watchlist', async () => {
			mockedUseAuth.mockReturnValue(
				authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);
			const { result } = renderHook(() => useSyncedWatchlist());
			await act(async () => {});
			mockedAuthFetch.mockClear();

			await act(async () => {
				result.current.markWatched(404);
			});

			expect(mockedAuthFetch).not.toHaveBeenCalled();
		});

		it('markUnwatched clears watchedAt locally and pushes the update remotely when authenticated', async () => {
			mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
			mockedUseAuth.mockReturnValue(
				authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);

			const { result } = renderHook(() => useSyncedWatchlist());
			await act(async () => {});
			mockedAuthFetch.mockClear();

			await act(async () => {
				result.current.addToWatchlist(entry);
			});
			await act(async () => {
				result.current.markWatched(entry.filmId);
			});
			mockedAuthFetch.mockClear();

			await act(async () => {
				result.current.markUnwatched(entry.filmId);
			});

			expect(getWatchlist()[0].watchedAt).toBeUndefined();
			expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: entry.title,
					year: entry.year,
					posterPath: entry.posterPath,
					addedAt: entry.addedAt,
				}),
			});
		});
	});
});
