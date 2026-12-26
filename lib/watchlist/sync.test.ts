import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { authFetch } from '../api-fetch';
import { useAuth } from '../cognito/client';
import { addToWatchlist, getWatchlist, getWatchlistRecords, replaceWatchlist, setFilmTone, setFilmGenres, __resetWatchlistForTests, type FilmTone, type WatchlistEntry } from './index';
import { backfillWatchlistEntryIfMissing, sweepMissingTones, __resetToneSweepForTests } from './enrichment';
import { refreshNextStaleWatchlistProvider, __resetFailedProviderFetchesForTests } from './providerRefresh';
import { putWatchlistEntryRemote } from './remoteWrites';
import { syncWatchlistOnSignIn, useLastSyncResult, __resetSyncedAccessTokenForTests } from './signInSync';
import { useSyncedWatchlist } from './sync';

vi.mock('../api-fetch', () => ({ authFetch: vi.fn() }));
vi.mock('../cognito/client', () => ({ useAuth: vi.fn(), onSignOut: vi.fn() }));

const mockedAuthFetch = vi.mocked(authFetch);
const mockedUseAuth = vi.mocked(useAuth);
const mockedFetch = vi.fn();
vi.stubGlobal('fetch', mockedFetch);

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
	__resetFailedProviderFetchesForTests();
	__resetToneSweepForTests();
	window.localStorage.clear();
	mockedAuthFetch.mockReset();
	mockedUseAuth.mockReset();
	mockedUseAuth.mockReturnValue(authState());
	mockedFetch.mockReset();
});

afterEach(() => {
	cleanup();
});

describe('sign-out registration', () => {
	// A plain static import wouldn't reliably observe a module-top-level call
	// made against a vi.mock'd dependency (the mock isn't "live" yet at that
	// point in module evaluation) — resetting the module registry and
	// re-importing dynamically inside the test sidesteps that, at the cost of
	// this getting its own independent copy of the module's state (harmless
	// here, since this test doesn't touch that state).
	it('registers clearing the watchlist to run on every sign-out', async () => {
		vi.resetModules();
		// resetModules gives a fresh copy of every module in the graph, so the
		// watchlist has to come from that same fresh copy too, or it won't be
		// the one the fresh sync module's listener clears.
		const { onSignOut: freshOnSignOut } = await import('../cognito/client');
		const fresh = await import('./index');
		await import('./sync');
		fresh.addToWatchlist(entry);

		vi.mocked(freshOnSignOut).mock.calls.forEach(([listener]) => listener());
		expect(fresh.getWatchlist()).toEqual([]);
	});
});

describe('syncWatchlistOnSignIn', () => {
	it('posts tombstones along with live entries, and keeps tombstones from the response', async () => {
		const removed: WatchlistEntry = { ...entry, filmId: 603, title: 'The Matrix', removedAt: '2026-02-01T00:00:00.000Z' };
		window.localStorage.setItem('cineflux:watchlist', JSON.stringify([entry, removed]));
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [entry, removed] }));

		await syncWatchlistOnSignIn('token-123');

		expect(JSON.parse(mockedAuthFetch.mock.calls[0][2]?.body as string)).toEqual({ entries: [entry, removed] });
		expect(getWatchlist()).toEqual([entry]);
		expect(getWatchlistRecords()).toEqual([entry, removed]);
	});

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

		await expect(syncWatchlistOnSignIn('token-123')).resolves.toBe(false);
		expect(getWatchlist()).toEqual([entry]);
	});
});

const tone: FilmTone = {
	energy: 1,
	impact: -1,
	world: -2,
	stimulus: 0,
	tone: -1,
	logic: 0,
	confidence: 'high',
};

describe('putWatchlistEntryRemote', () => {
	it('applies a tone from an ok response onto the local entry', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, tone } }));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()[0].tone).toEqual(tone);
	});

	it('leaves the local entry untouched on a non-ok response', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, tone } }, false));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()[0].tone).toBeUndefined();
	});

	it('applies genres from an ok response onto the local entry', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, genres: ['Horror', 'Comedy'] } }));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()[0].genres).toEqual(['Horror', 'Comedy']);
	});

	it('leaves the local entry\'s genres untouched on a non-ok response', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, genres: ['Horror'] } }, false));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()[0].genres).toBeUndefined();
	});

	it('PUTs the entry fields (without filmId) to /api/watchlist/<filmId>', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await putWatchlistEntryRemote('token-123', entry);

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

	it('includes providers/providersRegion/providersFetchedAt in the PUT body when present — unlike tone/genres/runtime, these are resolved client-side', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));
		const withProviders: WatchlistEntry = {
			...entry,
			providers: [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }],
			providersRegion: 'AU',
			providersFetchedAt: '2026-01-02T00:00:00.000Z',
		};

		await putWatchlistEntryRemote('token-123', withProviders);

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
				providers: [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }],
				providersRegion: 'AU',
				providersFetchedAt: '2026-01-02T00:00:00.000Z',
			}),
		});
	});

	it('swallows a rejection from authFetch', async () => {
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(putWatchlistEntryRemote('token-123', entry)).resolves.toBeUndefined();
	});
});

describe('putWatchlistEntryRemote with a tombstone', () => {
	const removedAt = '2026-02-01T00:00:00.000Z';

	it('PUTs the removal (removedAt included) rather than DELETEing the row', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok' }));

		await putWatchlistEntryRemote('token-123', { ...entry, removedAt });

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
				removedAt,
			}),
		});
	});

	it('adopts a tombstone from the response when the write lost to a removal made elsewhere', async () => {
		addToWatchlist({ ...entry, tone });
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, tone, removedAt } }));

		await putWatchlistEntryRemote('token-123', { ...entry, tone, watchedAt: '2026-01-10T00:00:00.000Z' });

		expect(getWatchlist()).toEqual([]);
		expect(getWatchlistRecords()[0].removedAt).toBe(removedAt);
	});

	it('adopts a re-add from the response when this device\'s removal lost to it', async () => {
		replaceWatchlist([{ ...entry, removedAt }]);
		const readded = { ...entry, addedAt: '2026-03-01T00:00:00.000Z', removedAt };
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: readded }));

		await putWatchlistEntryRemote('token-123', { ...entry, removedAt });

		expect(getWatchlist()).toEqual([readded]);
	});

	it('does not merge in a live response over a live local entry, so a local un-watch sticks', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, watchedAt: '2026-01-10T00:00:00.000Z' } }));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()[0].watchedAt).toBeUndefined();
	});

	it('leaves the local entry live when the response entry is live', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry }));

		await putWatchlistEntryRemote('token-123', entry);

		expect(getWatchlist()).toHaveLength(1);
	});
});

const filmDetails = { genres: [{ id: 878, name: 'Science Fiction' }], runtime: 148 };

// Answers each backfill route separately, since the tone and details fetches
// run in parallel and can't share a single Response body.
const routeFetch = ({ toneOk = true, detailsOk = true } = {}) => {
	mockedFetch.mockImplementation(async (url: string) => (
		url.endsWith('/tone') ? jsonResponse({ tone }, toneOk) : jsonResponse(filmDetails, detailsOk)
	));
};

const enriched: WatchlistEntry = { ...entry, tone, genres: ['Science Fiction'], runtime: 148 };

describe('backfillWatchlistEntryIfMissing', () => {
	it('does not call fetch when the entry already has a tone, genres, and runtime', async () => {
		await backfillWatchlistEntryIfMissing(enriched);

		expect(mockedFetch).not.toHaveBeenCalled();
	});

	it('applies the tone, genres, and runtime from successful fetches to the local entry', async () => {
		addToWatchlist(entry);
		routeFetch();

		await backfillWatchlistEntryIfMissing(entry);

		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}/tone`);
		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}`);
		expect(getWatchlist()[0]).toMatchObject({ tone, genres: ['Science Fiction'], runtime: 148 });
	});

	it('only fetches what is missing', async () => {
		addToWatchlist({ ...entry, tone });
		routeFetch();

		await backfillWatchlistEntryIfMissing({ ...entry, tone });

		expect(mockedFetch).toHaveBeenCalledTimes(1);
		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}`);
	});

	it('keeps genres the entry already has, filling in only the runtime', async () => {
		const partial: WatchlistEntry = { ...entry, tone, genres: [] };
		addToWatchlist(partial);
		routeFetch();

		await backfillWatchlistEntryIfMissing(partial);

		expect(getWatchlist()[0]).toMatchObject({ genres: [], runtime: 148 });
	});

	it('still applies the other half when one fetch returns non-ok', async () => {
		addToWatchlist(entry);
		routeFetch({ toneOk: false });

		await backfillWatchlistEntryIfMissing(entry);

		expect(getWatchlist()[0].tone).toBeUndefined();
		expect(getWatchlist()[0].runtime).toBe(148);
	});

	it('fails open when fetch rejects', async () => {
		mockedFetch.mockRejectedValue(new Error('offline'));

		await expect(backfillWatchlistEntryIfMissing(entry)).resolves.toBeUndefined();
	});
});

describe('sweepMissingTones', () => {
	it('signed out, fetches the tone for a live entry missing one', async () => {
		addToWatchlist({ ...entry, genres: ['Science Fiction'], runtime: 148 });
		routeFetch();

		sweepMissingTones(undefined);
		await flush();

		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}/tone`);
		expect(getWatchlist()[0].tone).toEqual(tone);
	});

	it('signed in, re-PUTs a live entry missing its tone and applies the stored one', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, tone } }));

		sweepMissingTones('token-123');
		await flush();

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', expect.objectContaining({ method: 'PUT' }));
		expect(mockedFetch).not.toHaveBeenCalled();
		expect(getWatchlist()[0].tone).toEqual(tone);
	});

	it('skips entries that already have a tone', async () => {
		addToWatchlist(enriched);

		sweepMissingTones(undefined);
		await flush();

		expect(mockedFetch).not.toHaveBeenCalled();
	});

	it('tries each film only once per load, even when scoring fails', async () => {
		addToWatchlist(entry);
		routeFetch({ toneOk: false });

		sweepMissingTones(undefined);
		await flush();
		sweepMissingTones(undefined);
		await flush();

		const toneCalls = mockedFetch.mock.calls.filter(([url]) => String(url).endsWith('/tone'));
		expect(toneCalls).toHaveLength(1);
	});

	it('scores one film at a time', async () => {
		addToWatchlist(entry);
		addToWatchlist({ ...entry, filmId: 1 });
		let resolveFirst!: (res: Response) => void;
		mockedAuthFetch
			.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }))
			.mockResolvedValue(jsonResponse({ status: 'ok' }));

		sweepMissingTones('token-123');
		await flush();

		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);

		resolveFirst(jsonResponse({ status: 'ok' }));
		await flush();

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
	});

	it('skips an entry that gained a tone while waiting its turn', async () => {
		addToWatchlist(entry);
		addToWatchlist({ ...entry, filmId: 1 });
		let resolveFirst!: (res: Response) => void;
		mockedAuthFetch.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }));

		sweepMissingTones('token-123');
		await flush();
		setFilmTone(1, tone);
		resolveFirst(jsonResponse({ status: 'ok' }));
		await flush();

		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);
	});
});

describe('refreshNextStaleWatchlistProvider', () => {
	it('returns false and fetches nothing when no entry is stale', async () => {
		addToWatchlist({ ...entry, providers: [], providersRegion: 'AU', providersFetchedAt: new Date().toISOString() });

		const didWork = await refreshNextStaleWatchlistProvider('AU', undefined);

		expect(didWork).toBe(false);
		expect(mockedFetch).not.toHaveBeenCalled();
	});

	it('fetches and applies providers for a stale entry, keyed to the given region', async () => {
		addToWatchlist(entry);
		mockedFetch.mockResolvedValue(jsonResponse({ flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: null, display_priority: 1 }] }));

		const didWork = await refreshNextStaleWatchlistProvider('AU', undefined);

		expect(didWork).toBe(true);
		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}/watch-providers?region=AU`);
		expect(getWatchlist()[0].providers).toEqual([{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }]);
		expect(getWatchlist()[0].providersRegion).toBe('AU');
	});

	it('also pushes the refreshed entry to the account when an access token is given', async () => {
		addToWatchlist(entry);
		mockedFetch.mockResolvedValue(jsonResponse(null));
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await refreshNextStaleWatchlistProvider('AU', 'token-123');

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', expect.objectContaining({ method: 'PUT' }));
	});

	it('does not push to the account when no access token is given', async () => {
		addToWatchlist(entry);
		mockedFetch.mockResolvedValue(jsonResponse(null));

		await refreshNextStaleWatchlistProvider('AU', undefined);

		expect(mockedAuthFetch).not.toHaveBeenCalled();
	});

	it('marks the film as failed (rather than retrying immediately) on a non-ok response, so a second call moves on', async () => {
		addToWatchlist(entry);
		addToWatchlist({ ...entry, filmId: 603, title: 'The Matrix' });
		mockedFetch.mockResolvedValueOnce(jsonResponse({}, false));
		mockedFetch.mockResolvedValueOnce(jsonResponse(null));

		const first = await refreshNextStaleWatchlistProvider('AU', undefined);
		const second = await refreshNextStaleWatchlistProvider('AU', undefined);

		expect(first).toBe(true);
		expect(second).toBe(true);
		expect(mockedFetch).toHaveBeenCalledTimes(2);
		expect(mockedFetch).toHaveBeenNthCalledWith(1, `/api/film/${entry.filmId}/watch-providers?region=AU`);
		expect(mockedFetch).toHaveBeenNthCalledWith(2, `/api/film/603/watch-providers?region=AU`);
	});

	it('fails open and marks the film as failed when fetch rejects', async () => {
		addToWatchlist(entry);
		mockedFetch.mockRejectedValueOnce(new Error('offline'));
		mockedFetch.mockResolvedValueOnce(jsonResponse(null));

		const first = await refreshNextStaleWatchlistProvider('AU', undefined);
		expect(first).toBe(true);
		expect(getWatchlist()[0].providers).toBeUndefined();

		// A second call doesn't retry the same (now-failed-this-session) film —
		// nothing else is stale, so there's no more work to do.
		const second = await refreshNextStaleWatchlistProvider('AU', undefined);
		expect(second).toBe(false);
		expect(mockedFetch).toHaveBeenCalledTimes(1);
	});
});

describe('syncWatchlistOnSignIn preserves a tone that lands locally mid-request', () => {
	it('does not erase a tone set by a concurrent putWatchlistEntryRemote before the sync response is applied', async () => {
		addToWatchlist(entry);
		let resolveSync!: (res: Response) => void;
		mockedAuthFetch.mockReturnValueOnce(new Promise(resolve => { resolveSync = resolve; }));

		const syncPromise = syncWatchlistOnSignIn('token-123');

		// The sync's own snapshot of `entry` (sent in its request body, already
		// captured above) predates this — a per-film add PUT resolving while
		// the sync is still in flight and patching the tone in locally.
		setFilmTone(entry.filmId, tone);

		// The sync's response reflects what the server saw at query time —
		// before that tone existed anywhere — so it comes back toneless for
		// this film.
		resolveSync(jsonResponse({ entries: [{ ...entry, tone: undefined }] }));
		await syncPromise;

		expect(getWatchlist()[0].tone).toEqual(tone);
	});
});

describe('syncWatchlistOnSignIn preserves genres that land locally mid-request', () => {
	it('does not erase genres set by a concurrent putWatchlistEntryRemote before the sync response is applied', async () => {
		addToWatchlist(entry);
		let resolveSync!: (res: Response) => void;
		mockedAuthFetch.mockReturnValueOnce(new Promise(resolve => { resolveSync = resolve; }));

		const syncPromise = syncWatchlistOnSignIn('token-123');

		// The sync's own snapshot of `entry` (sent in its request body, already
		// captured above) predates this — a per-film add PUT resolving while
		// the sync is still in flight and backfilling genres locally.
		setFilmGenres(entry.filmId, ['Horror', 'Comedy']);

		// The sync's response reflects what the server saw at query time —
		// before those genres existed anywhere — so it comes back genre-less
		// for this film.
		resolveSync(jsonResponse({ entries: [{ ...entry, genres: undefined }] }));
		await syncPromise;

		expect(getWatchlist()[0].genres).toEqual(['Horror', 'Comedy']);
	});
});

describe('overlapping writes to the same filmId', () => {
	it('holds off a second write until an in-flight one for the same filmId has landed', async () => {
		let resolveFirst!: (res: Response) => void;
		mockedAuthFetch.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));

		const first = putWatchlistEntryRemote('token-123', entry);
		const second = putWatchlistEntryRemote('token-123', { ...entry, removedAt: '2026-02-01T00:00:00.000Z' });

		await flush();
		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);

		resolveFirst(jsonResponse({ status: 'ok' }));
		await Promise.all([first, second]);

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
	});

	it('does not hold up a write to a different filmId', async () => {
		let resolveFirst!: (res: Response) => void;
		mockedAuthFetch.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));

		const first = putWatchlistEntryRemote('token-123', entry);
		const second = putWatchlistEntryRemote('token-123', { ...entry, filmId: 603, title: 'The Matrix' });

		await flush();
		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);

		resolveFirst(jsonResponse({ status: 'ok' }));
		await Promise.all([first, second]);
	});
});

describe('syncWatchlistOnSignIn results', () => {
	it('resolves true on success and false on a non-ok response, keeping the last result', async () => {
		const { result } = renderHook(() => useLastSyncResult());
		expect(result.current).toBeUndefined();

		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ entries: [] }));
		await act(async () => {
			await expect(syncWatchlistOnSignIn('token-123')).resolves.toBe(true);
		});
		expect(result.current).toBe('synced');

		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ error: 'down' }, false));
		await act(async () => {
			await expect(syncWatchlistOnSignIn('token-456')).resolves.toBe(false);
		});
		expect(result.current).toBe('failed');
	});

	it('gives a repeat call for the same token the first call\'s result', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));

		const first = syncWatchlistOnSignIn('token-123');
		const second = syncWatchlistOnSignIn('token-123');

		await expect(second).resolves.toBe(true);
		await expect(first).resolves.toBe(true);
		await expect(syncWatchlistOnSignIn('token-123')).resolves.toBe(true);
		expect(mockedAuthFetch).toHaveBeenCalledTimes(1);
	});

	it('syncs again when forced, even for a token already synced', async () => {
		mockedAuthFetch.mockResolvedValueOnce(jsonResponse({ entries: [] }));
		mockedAuthFetch.mockRejectedValueOnce(new Error('offline'));

		await syncWatchlistOnSignIn('token-123');
		await expect(syncWatchlistOnSignIn('token-123', { force: true })).resolves.toBe(false);

		expect(mockedAuthFetch).toHaveBeenCalledTimes(2);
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

	it('addToWatchlist does not use authFetch when signed out, but backfills missing tone, genres, and runtime via plain fetch', async () => {
		routeFetch();
		const { result } = renderHook(() => useSyncedWatchlist());

		await act(async () => {
			result.current.addToWatchlist(entry);
		});
		await flush();

		expect(mockedAuthFetch).not.toHaveBeenCalled();
		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}/tone`);
		expect(mockedFetch).toHaveBeenCalledWith(`/api/film/${entry.filmId}`);
		expect(getWatchlist()[0]).toMatchObject({ tone, genres: ['Science Fiction'], runtime: 148 });
	});

	it('addToWatchlist does not call fetch when signed out and the entry is already enriched', async () => {
		const { result } = renderHook(() => useSyncedWatchlist());

		act(() => {
			result.current.addToWatchlist(enriched);
		});

		expect(mockedAuthFetch).not.toHaveBeenCalled();
		expect(mockedFetch).not.toHaveBeenCalled();
		expect(getWatchlist()[0].tone).toEqual(tone);
	});

	it('removeFromWatchlist keeps a local tombstone and PUTs it to the remote when authenticated', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));
		mockedUseAuth.mockReturnValue(
			authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
		);

		const { result } = renderHook(() => useSyncedWatchlist());
		await act(async () => {});
		await act(async () => {
			result.current.addToWatchlist(entry);
		});
		mockedAuthFetch.mockClear();

		await act(async () => {
			result.current.removeFromWatchlist(entry.filmId);
		});

		expect(result.current.watchlist).toEqual([]);
		const { removedAt } = getWatchlistRecords()[0];
		expect(removedAt).toBeTruthy();
		const [url, token, init] = mockedAuthFetch.mock.calls[0];
		expect([url, token, init?.method]).toEqual([`/api/watchlist/${entry.filmId}`, 'token-123', 'PUT']);
		expect(JSON.parse(init?.body as string).removedAt).toBe(removedAt);
	});

	it('removeFromWatchlist keeps a local tombstone without any network call when signed out', async () => {
		const { result } = renderHook(() => useSyncedWatchlist());
		act(() => {
			result.current.addToWatchlist(enriched);
		});

		act(() => {
			result.current.removeFromWatchlist(entry.filmId);
		});

		expect(result.current.watchlist).toEqual([]);
		expect(getWatchlistRecords()[0].removedAt).toBeTruthy();
		expect(mockedAuthFetch).not.toHaveBeenCalled();
		expect(mockedFetch).not.toHaveBeenCalled();
	});

	it('addToWatchlist on a removed film pushes the re-added record, reusing its tone', async () => {
		const removed: WatchlistEntry = { ...entry, tone, watchedAt: '2026-01-05T00:00:00.000Z', removedAt: '2026-02-01T00:00:00.000Z' };
		window.localStorage.setItem('cineflux:watchlist', JSON.stringify([removed]));
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [removed] }));
		mockedUseAuth.mockReturnValue(
			authState({ isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
		);

		const { result } = renderHook(() => useSyncedWatchlist());
		await act(async () => {});
		mockedAuthFetch.mockClear();
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok' }));

		await act(async () => {
			result.current.addToWatchlist({ ...entry, addedAt: '2026-03-01T00:00:00.000Z' });
		});

		expect(result.current.watchlist).toHaveLength(1);
		const body = JSON.parse(mockedAuthFetch.mock.calls[0][2]?.body as string);
		expect(body).toEqual({
			title: entry.title,
			year: entry.year,
			posterPath: entry.posterPath,
			addedAt: '2026-03-01T00:00:00.000Z',
			removedAt: '2026-02-01T00:00:00.000Z',
		});
		expect(result.current.watchlist[0].tone).toEqual(tone);
		expect(result.current.isWatched(entry.filmId)).toBe(false);
	});

	describe('tone sweep', () => {
		it('runs on mount when signed out', async () => {
			addToWatchlist({ ...entry, genres: ['Science Fiction'], runtime: 148 });
			routeFetch();
			mockedUseAuth.mockReturnValue(authState({ isLoading: false }));

			renderHook(() => useSyncedWatchlist());
			await flush();

			expect(getWatchlist()[0].tone).toEqual(tone);
		});

		it('waits for auth to resolve', async () => {
			addToWatchlist(entry);
			mockedUseAuth.mockReturnValue(authState({ isLoading: true }));

			renderHook(() => useSyncedWatchlist());
			await flush();

			expect(mockedFetch).not.toHaveBeenCalled();
		});

		it('signed in, waits for the restore sync to settle, then re-PUTs entries it left without a tone', async () => {
			addToWatchlist(entry);
			let resolveSync!: (res: Response) => void;
			mockedAuthFetch
				.mockReturnValueOnce(new Promise(resolve => { resolveSync = resolve; }))
				.mockResolvedValue(jsonResponse({ status: 'ok', entry: { ...entry, tone } }));
			mockedUseAuth.mockReturnValue(
				authState({ isLoading: false, isAuthenticated: true, user: { access_token: 'token-123' } as AuthState['user'] }),
			);

			renderHook(() => useSyncedWatchlist());
			await flush();

			expect(mockedAuthFetch).toHaveBeenCalledTimes(1);

			resolveSync(jsonResponse({ entries: [entry] }));
			await flush();

			expect(mockedAuthFetch).toHaveBeenLastCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', expect.objectContaining({ method: 'PUT' }));
			expect(getWatchlist()[0].tone).toEqual(tone);
		});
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

	describe('setWatchStatus', () => {
		it('adds a film not on the watchlist, unwatched, for "toWatch" — building the entry only then', () => {
			const buildEntry = vi.fn(() => enriched);
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'toWatch', buildEntry);
			});

			expect(buildEntry).toHaveBeenCalledTimes(1);
			expect(result.current.watchStatus(entry.filmId)).toBe('toWatch');
		});

		it('saves a film not on the watchlist as watched-only for a watched status', () => {
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watchedOnly', () => enriched);
			});

			expect(result.current.watchStatus(entry.filmId)).toBe('watchedOnly');
			expect(getWatchlistRecords()[0].watchedOnly).toBe(true);
		});

		it('queues a watched-only film for "toWatch", keeping it on the list', () => {
			const { result } = renderHook(() => useSyncedWatchlist());
			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watchedOnly', () => enriched);
			});

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'toWatch', () => enriched);
			});

			expect(result.current.watchStatus(entry.filmId)).toBe('toWatch');
			expect(getWatchlistRecords()[0].watchedOnly).toBeUndefined();
			expect(getWatchlistRecords()[0].removedAt).toBeUndefined();
		});

		it('keeps a watched-only film watched-only when it is marked watched again', () => {
			const { result } = renderHook(() => useSyncedWatchlist());
			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watchedOnly', () => enriched);
			});

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watched', () => enriched);
			});

			expect(result.current.watchStatus(entry.filmId)).toBe('watchedOnly');
		});

		it('marks a queued film watched without flagging it watched-only', () => {
			addToWatchlist(enriched);
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watched', () => enriched);
			});

			expect(result.current.watchStatus(entry.filmId)).toBe('watched');
			expect(getWatchlistRecords()[0].watchedOnly).toBeUndefined();
		});

		it('marks a listed film watched and back to unwatched without rebuilding its entry', () => {
			addToWatchlist(enriched);
			const buildEntry = vi.fn(() => enriched);
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'watched', buildEntry);
			});
			expect(result.current.watchStatus(entry.filmId)).toBe('watched');

			act(() => {
				result.current.setWatchStatus(entry.filmId, 'toWatch', buildEntry);
			});
			expect(result.current.watchStatus(entry.filmId)).toBe('toWatch');
			expect(buildEntry).not.toHaveBeenCalled();
		});

		it('removes a listed film for undefined', () => {
			addToWatchlist(enriched);
			const { result } = renderHook(() => useSyncedWatchlist());

			act(() => {
				result.current.setWatchStatus(entry.filmId, undefined, () => enriched);
			});

			expect(result.current.watchStatus(entry.filmId)).toBeUndefined();
			expect(getWatchlistRecords()[0].removedAt).toBeTruthy();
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
