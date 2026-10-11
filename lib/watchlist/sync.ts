'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { authFetch } from '@/lib/api-fetch';
import { onSignOut, useAuth } from '@/lib/cognito/client';
import type { FilmDetails, WatchProviders } from '@/lib/tmdb/film';
import {
	clearWatchlist,
	flattenWatchProviders,
	getWatchlist,
	getWatchlistRecords,
	isProvidersStale,
	mergeIntoWatchlist,
	replaceWatchlist,
	setFilmTone,
	setFilmGenres,
	setFilmProviders,
	setFilmRuntime,
	useWatchlist,
	type FilmTone,
	type WatchlistEntry,
	type WatchStatus,
} from '@/lib/watchlist';
import { isLive } from './merge';

// Registered once at module load, not inside a component — this module is
// always loaded (useSyncedWatchlist is used by the root-mounted
// WatchlistPanel), so the listener is in place before any sign-out can
// happen. Keeps lib/cognito/client.tsx itself unaware of the watchlist
// domain; it only exposes the generic onSignOut hook.
onSignOut(clearWatchlist);

// Module-level, not per-hook-instance: useSyncedWatchlist mounts in more than
// one place at once (e.g. WatchlistPanel and the film detail layout), and a
// restored session (opening a new tab while already signed in) has no single
// "sign-in" call site the way the sign-in popup flow does — every mounted
// consumer's effect fires independently, so this dedups them to one request
// per access token. Cleared on failure so a later attempt (new mount, next
// token refresh) gets another chance, matching the fail-open behavior below.
let syncedAccessToken: string | undefined;

// Also shared at module level, and for the same reason: whichever mounted
// consumer's effect actually ends up making the request, every consumer's
// isLoading should reflect it — not just the one that happened to fire first.
let isSyncing = false;
const syncListeners = new Set<() => void>();

const setSyncing = (value: boolean) => {
	if (isSyncing === value) return;
	isSyncing = value;
	syncListeners.forEach(listener => listener());
};

const subscribeSyncing = (listener: () => void) => {
	syncListeners.add(listener);
	return () => syncListeners.delete(listener);
};

const getSyncingSnapshot = () => isSyncing;
const getSyncingServerSnapshot = () => false;

// Test-only escape hatch, same rationale as __resetWatchlistForTests in
// ./index.ts: this module-level dedup/state would otherwise leak between
// test cases. Not used by application code.
export const __resetSyncedAccessTokenForTests = () => {
	syncedAccessToken = undefined;
	isSyncing = false;
	syncListeners.clear();
};

// Runs at most once per distinct access token — called from
// useSyncedWatchlist's effect whenever it sees an authenticated user, which
// covers both a fresh sign-in (the popup resolving flips auth state) and a
// session restored on load (new tab, page refresh). Fails open: if the sync
// request errors (network, DynamoDB, etc.), local storage is left as-is and
// simply gets another chance later — a failed sync never blocks sign-in or
// the app being usable.
export async function syncWatchlistOnSignIn(accessToken: string): Promise<void> {
	if (accessToken === syncedAccessToken) return;
	syncedAccessToken = accessToken;
	setSyncing(true);
	try {
		const res = await authFetch('/api/watchlist/sync', accessToken, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ entries: getWatchlistRecords() }),
		});
		if (!res.ok) {
			syncedAccessToken = undefined;
			return;
		}

		const data: { entries?: WatchlistEntry[] } = await res.json();
		if (Array.isArray(data.entries)) {
			// This request's own snapshot of the local watchlist (sent in the
			// body above) was taken before this async round trip — an
			// putWatchlistEntryRemote PUT for a film added around the same time
			// can land its tone or genres into the local store after that
			// snapshot but before this response does. Without this, replacing
			// the whole store with a response that predates that value would
			// erase it, even though it's already sitting in local storage
			// right now.
			const currentTones = new Map(getWatchlistRecords().map(entry => [entry.filmId, entry.tone]));
			const currentGenres = new Map(getWatchlistRecords().map(entry => [entry.filmId, entry.genres]));
			const currentRuntimes = new Map(getWatchlistRecords().map(entry => [entry.filmId, entry.runtime]));
			replaceWatchlist(data.entries.map(entry => {
				const tone = entry.tone ?? currentTones.get(entry.filmId);
				const genres = entry.genres ?? currentGenres.get(entry.filmId);
				const runtime = entry.runtime ?? currentRuntimes.get(entry.filmId);
				return { ...entry, ...(tone ? { tone } : {}), ...(genres ? { genres } : {}), ...(typeof runtime === 'number' ? { runtime } : {}) };
			}));
		}
	} catch {
		// offline / request failed — local watchlist stays as the source of
		// truth until the next successful sign-in sync
		syncedAccessToken = undefined;
	} finally {
		setSyncing(false);
	}
}

// putWatchlistEntryRemote is used for every write — add, remove,
// markWatched/markUnwatched, and the provider refresh — all to the same row.
// The PUT route reads the row's existing tone once, then writes; if two of
// these overlap for the same filmId (e.g. "Mark as watched" clicked right
// after "Add to watchlist", before its tone-scoring round trip lands), both
// requests can see no tone yet, and whichever write lands last wins outright
// — silently dropping the other's tone. Chaining per filmId so a call only
// starts once every earlier one for that filmId has actually landed closes
// that race (and stops it double-scoring the same film in the process).
const pendingByFilmId = new Map<number, Promise<void>>();

function serializedByFilmId(filmId: number, run: () => Promise<void>): Promise<void> {
	const next = (pendingByFilmId.get(filmId) ?? Promise.resolve()).then(run, run);
	pendingByFilmId.set(filmId, next);
	next.finally(() => {
		if (pendingByFilmId.get(filmId) === next) pendingByFilmId.delete(filmId);
	});
	return next;
}

// Fire-and-forget, fail-open exactly like syncWatchlistOnSignIn above: the
// local mutation has already happened by the time these are called, so a
// failed request here just means the account copy is stale until the next
// successful call — never something to surface to the user or retry inline.
// Every write sends the whole record — watchedAt present or not, removedAt
// for a removal — and the PUT route resolves it against the stored row (see
// resolveEntryWrite in ./merge.ts), so no separate endpoint is needed for
// watched state or removal.
export function putWatchlistEntryRemote(accessToken: string, entry: WatchlistEntry): Promise<void> {
	return serializedByFilmId(entry.filmId, async () => {
		try {
			const res = await authFetch(`/api/watchlist/${entry.filmId}`, accessToken, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: entry.title,
					year: entry.year,
					posterPath: entry.posterPath,
					addedAt: entry.addedAt,
					...(entry.watchedAt ? { watchedAt: entry.watchedAt } : {}),
					...(entry.lastAddedAt ? { lastAddedAt: entry.lastAddedAt } : {}),
					...(entry.removedAt ? { removedAt: entry.removedAt } : {}),
					// Unlike tone/genres/runtime, providers are resolved client-side
					// (TMDB's watch-providers data is region-specific, and the
					// region itself only ever resolves in the browser — see
					// useUserRegion) rather than by the PUT route, so they ride
					// through here instead of being deliberately left off this body
					// the way tone/genres/runtime are.
					...(entry.providers ? {
						providers: entry.providers,
						providersRegion: entry.providersRegion,
						providersFetchedAt: entry.providersFetchedAt,
					} : {}),
				}),
			});
			if (!res.ok) return;

			const data: { entry?: WatchlistEntry } = await res.json();
			const stored = data.entry;
			if (!stored) return;

			// The write lost to a removal or re-add made on another device that
			// this one hasn't synced yet — merge it in, so this device's list
			// agrees now rather than at the next sign-in. Only then: merging an
			// account copy that agrees on liveness could bring back a watched
			// state this device has since cleared.
			const local = getWatchlistRecords().find(e => e.filmId === entry.filmId);
			if (local && isLive(local) !== isLive(stored)) mergeIntoWatchlist(stored);

			// A film's tone, genres, and runtime are resolved server-side (tone
			// scored via OpenAI, genres/runtime fetched from TMDB); this is the
			// immediate path for any of them to reach the local copy, rather
			// than waiting on a later sign-in sync (see mergeEntries in
			// ./merge.ts for that path).
			if (stored.tone) setFilmTone(entry.filmId, stored.tone);
			if (stored.genres) setFilmGenres(entry.filmId, stored.genres);
			if (typeof stored.runtime === 'number') setFilmRuntime(entry.filmId, stored.runtime);
		} catch {
			// see syncWatchlistOnSignIn
		}
	});
}

// The signed-out counterpart to the PUT route's server-side enrichment: a
// signed-out add gets no tone, genres, or runtime from anywhere else. Covers
// a click on the film page's "Add" before its own tone fetch has resolved
// (tone is the slowest of that page's fetches, being OpenAI-backed), and an
// add from somewhere with no film details to hand at all (a landing-page
// suggestion). Hits the same shared, cached /api/film/[id] routes the film
// page uses, so these are cheap cache reads in the common case — fail-open
// and fire-and-forget like putWatchlistEntryRemote above, reusing the same
// per-filmId dedup so a rapid re-add can't race itself.
export function backfillWatchlistEntryIfMissing(entry: WatchlistEntry): Promise<void> {
	const needsTone = !entry.tone;
	const needsDetails = !entry.genres || entry.runtime === undefined;
	if (!needsTone && !needsDetails) return Promise.resolve();
	return serializedByFilmId(entry.filmId, async () => {
		await Promise.all([
			needsTone && (async () => {
				try {
					const res = await fetch(`/api/film/${entry.filmId}/tone`);
					if (!res.ok) return;
					const data: { tone?: FilmTone } = await res.json();
					if (data.tone) setFilmTone(entry.filmId, data.tone);
				} catch {
					// fail open — see syncWatchlistOnSignIn
				}
			})(),
			needsDetails && (async () => {
				try {
					const res = await fetch(`/api/film/${entry.filmId}`);
					if (!res.ok) return;
					const film: FilmDetails = await res.json();
					if (!entry.genres) setFilmGenres(entry.filmId, film.genres.map(genre => genre.name));
					if (entry.runtime === undefined) setFilmRuntime(entry.filmId, film.runtime);
				} catch {
					// fail open — see syncWatchlistOnSignIn
				}
			})(),
		]);
	});
}

// Films the sweep below has already tried to score on this page load —
// once each, so one that can't be scored (a TMDB or OpenAI error) isn't
// retried on every render, only on the next load.
const toneSweptFilmIds = new Set<number>();
// One film at a time across the whole sweep, so a backlog of unscored films
// (each possibly a fresh OpenAI call) doesn't fire all at once.
let toneSweepTail: Promise<void> = Promise.resolve();

// Test-only escape hatch, same rationale as the other __reset*ForTests
// helpers in this module.
export const __resetToneSweepForTests = () => {
	toneSweptFilmIds.clear();
	toneSweepTail = Promise.resolve();
};

// The catch-all for a live entry still missing its tone after load, i.e. one
// whose add-time scoring never reached the watchlist (the tab closed first,
// the request failed, or the PUT route's row write failed after scoring).
// Signed in, re-PUTting the entry has the route score it onto the row and
// send it back; signed out, it gets the same top-up a fresh add does.
export function sweepMissingTones(accessToken: string | undefined): void {
	for (const entry of getWatchlist()) {
		if (entry.tone || toneSweptFilmIds.has(entry.filmId)) continue;
		toneSweptFilmIds.add(entry.filmId);
		toneSweepTail = toneSweepTail.then(() => {
			// Re-read when its turn comes — an earlier write, or a sync that
			// landed meanwhile, may have filled or removed it since.
			const current = getWatchlist().find(e => e.filmId === entry.filmId);
			if (!current || current.tone) return;
			return accessToken ? putWatchlistEntryRemote(accessToken, current) : backfillWatchlistEntryIfMissing(current);
		});
	}
}

// Session-only memory of which films' provider fetch failed recently — not
// persisted, so it resets on reload, but keeps a single broken lookup (bad
// filmId, a TMDB outage) from hot-looping the background refresh below
// instead of making room for the rest of the watchlist. A fresh page load
// (or a region change, which clears isProvidersStale's own reason to skip
// it) gets another chance.
const failedProviderFetchIds = new Set<number>();

// Test-only escape hatch, same rationale as the other __reset*ForTests
// helpers in this module.
export const __resetFailedProviderFetchesForTests = () => {
	failedProviderFetchIds.clear();
};

// One unit of the background provider refresh: finds a single entry whose
// provider snapshot is missing, stale, or for the wrong region (see
// isProvidersStale) and refreshes it via the same public, region-aware
// route the film page itself already uses for this. Returns whether it did
// anything, so the caller's loop knows whether there's more work queued up
// right now or it should back off.
export async function refreshNextStaleWatchlistProvider(
	region: string,
	accessToken: string | undefined
): Promise<boolean> {
	const stale = getWatchlist().find(
		entry => !failedProviderFetchIds.has(entry.filmId) && isProvidersStale(entry, region)
	);
	if (!stale) return false;

	try {
		const res = await fetch(`/api/film/${stale.filmId}/watch-providers?region=${region}`);
		if (!res.ok) {
			failedProviderFetchIds.add(stale.filmId);
			return true;
		}

		const data: WatchProviders | null = await res.json();
		const fetchedAt = new Date().toISOString();
		setFilmProviders(stale.filmId, flattenWatchProviders(data), region, fetchedAt);

		// Push straight to the account copy too, same immediate-round-trip
		// reasoning as putWatchlistEntryRemote's own tone/genres/runtime adoption
		// — otherwise this device's fresh snapshot only reaches the account on
		// the next unrelated write to this film.
		if (accessToken) {
			const updated = getWatchlist().find(e => e.filmId === stale.filmId);
			if (updated) await putWatchlistEntryRemote(accessToken, updated);
		}
	} catch {
		// offline / request failed — fail open like the rest of this module,
		// but remembered for this session (see failedProviderFetchIds above)
		// rather than retried on the very next tick.
		failedProviderFetchIds.add(stale.filmId);
	}
	return true;
}

// Busy vs. idle polling cadence for the hook below: a backlog (the very
// first run of this feature, or a long-unopened app) drains at one TMDB
// request every 1.5s rather than all at once, and once there's nothing left
// to do, checking back once a minute is enough to pick up a newly-added
// film or one that's just crossed the staleness threshold — no reason to
// poll any faster than that while idle.
const PROVIDER_REFRESH_BUSY_INTERVAL_MS = 1500;
const PROVIDER_REFRESH_IDLE_INTERVAL_MS = 60_000;

// Drives refreshNextStaleWatchlistProvider for as long as `enabled` stays
// true. `enabled` lets the one caller (WatchlistPanel, globally mounted via
// the root layout's header bar) hold off starting this — and resolving
// `region` in the first place, see useUserRegion — until the watchlist
// filter sheet has actually been opened once, so a visitor who never
// touches it is never prompted for location on every page load.
export function useWatchlistProviderRefresh(enabled: boolean, region: string): void {
	const auth = useAuth();
	// Re-read every tick via a ref rather than closed over by `tick` below,
	// so a sign-in that happens mid-loop is picked up by the very next
	// refresh instead of waiting for this effect to tear down and restart.
	const accessTokenRef = useRef<string | undefined>(undefined);
	accessTokenRef.current = auth.isAuthenticated ? auth.user?.access_token : undefined;

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;

		const tick = async () => {
			if (cancelled) return;
			const didWork = await refreshNextStaleWatchlistProvider(region, accessTokenRef.current);
			if (cancelled) return;
			timer = setTimeout(tick, didWork ? PROVIDER_REFRESH_BUSY_INTERVAL_MS : PROVIDER_REFRESH_IDLE_INTERVAL_MS);
		};

		timer = setTimeout(tick, PROVIDER_REFRESH_BUSY_INTERVAL_MS);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [enabled, region]);
}

// Composes the local watchlist store with remote sync so callers can mutate
// the watchlist without knowing whether the user is signed in — signed-out
// callers just get the local-only behavior of useWatchlist().
export function useSyncedWatchlist() {
	const auth = useAuth();
	const {
		watchlist,
		addToWatchlist: addLocal,
		removeFromWatchlist: removeLocal,
		isInWatchlist,
		isWatched,
		watchStatus,
		markWatched: markWatchedLocal,
		markUnwatched: markUnwatchedLocal,
	} = useWatchlist();
	const isSyncing = useSyncExternalStore(subscribeSyncing, getSyncingSnapshot, getSyncingServerSnapshot);

	// Covers a session that's already authenticated on mount (a restored
	// session in a new tab, or a page refresh) — the explicit sign-in flow
	// in WatchlistPanel only fires syncWatchlistOnSignIn for the popup path.
	useEffect(() => {
		if (auth.isAuthenticated && auth.user?.access_token) {
			syncWatchlistOnSignIn(auth.user.access_token);
		}
	}, [auth.isAuthenticated, auth.user?.access_token]);

	// True until we both know whether there's an account to sync against
	// (auth.isLoading) and, if so, that sync has settled — the window during
	// which the watchlist shown might not yet be the real, reconciled one.
	const isLoading = auth.isLoading || isSyncing;

	// After the sign-in sync settles, since that fills tones from the shared
	// cache itself (see the sync route) — reading the live syncing flag, not
	// isLoading: on the render where auth resolves, the effect above has only
	// just started that sync, which this render's isLoading can't reflect.
	useEffect(() => {
		if (auth.isLoading || getSyncingSnapshot()) return;
		sweepMissingTones(auth.isAuthenticated ? auth.user?.access_token : undefined);
	}, [isLoading, auth.isLoading, auth.isAuthenticated, auth.user?.access_token]);

	const addToWatchlist = useCallback((entry: WatchlistEntry) => {
		const added = addLocal(entry);
		if (auth.isAuthenticated && auth.user?.access_token) {
			putWatchlistEntryRemote(auth.user.access_token, added);
		} else {
			backfillWatchlistEntryIfMissing(added);
		}
	}, [addLocal, auth.isAuthenticated, auth.user?.access_token]);

	const removeFromWatchlist = useCallback((filmId: number) => {
		const removed = removeLocal(filmId);
		if (removed && auth.isAuthenticated && auth.user?.access_token) {
			putWatchlistEntryRemote(auth.user.access_token, removed);
		}
	}, [removeLocal, auth.isAuthenticated, auth.user?.access_token]);

	const markWatched = useCallback((filmId: number) => {
		const updated = markWatchedLocal(filmId);
		if (updated && auth.isAuthenticated && auth.user?.access_token) {
			putWatchlistEntryRemote(auth.user.access_token, updated);
		}
	}, [markWatchedLocal, auth.isAuthenticated, auth.user?.access_token]);

	const markUnwatched = useCallback((filmId: number) => {
		const updated = markUnwatchedLocal(filmId);
		if (updated && auth.isAuthenticated && auth.user?.access_token) {
			putWatchlistEntryRemote(auth.user.access_token, updated);
		}
	}, [markUnwatchedLocal, auth.isAuthenticated, auth.user?.access_token]);

	// The one mapping from "the status this film should now have" to the
	// mutations above — for a control that deals in statuses rather than in
	// the mutations themselves (see WatchStatusControls). buildEntry is only
	// called when the film actually needs adding, so a caller can defer
	// assembling a full entry until then.
	const setWatchStatus = useCallback((filmId: number, next: WatchStatus | undefined, buildEntry: () => WatchlistEntry) => {
		if (next === undefined) {
			removeFromWatchlist(filmId);
			return;
		}
		if (!isInWatchlist(filmId)) {
			// A fresh add is already unwatched (see addToWatchlist), so only
			// 'watched' needs a second write.
			addToWatchlist(buildEntry());
			if (next === 'watched') markWatched(filmId);
			return;
		}
		if (next === 'watched') markWatched(filmId);
		else markUnwatched(filmId);
	}, [isInWatchlist, addToWatchlist, removeFromWatchlist, markWatched, markUnwatched]);

	return {
		watchlist,
		isInWatchlist,
		isWatched,
		watchStatus,
		addToWatchlist,
		removeFromWatchlist,
		markWatched,
		markUnwatched,
		setWatchStatus,
		isLoading,
	};
}
