'use client';

import { authFetch } from '@/lib/api-fetch';
import { onSignOut } from '@/lib/cognito/client';
import { createStore } from '@/lib/createStore';
import { clearWatchlist, getWatchlistRecords, replaceWatchlist, type WatchlistEntry } from '@/lib/watchlist';

// Registered once at module load, not inside a component, so the listener is
// in place before any sign-out can happen. Keeps the auth client itself
// unaware of the watchlist domain; it only exposes the generic onSignOut hook.
onSignOut(clearWatchlist);

// Module-level, not per-hook-instance: the synced watchlist hook mounts in
// more than one place at once, and a restored session (opening a new tab
// while already signed in) has no single "sign-in" call site the way the
// sign-in popup flow does — every mounted consumer's effect fires
// independently, so this dedups them to one request per access token. Cleared on failure so a later attempt (new mount, next
// token refresh) gets another chance, matching the fail-open behavior below.
let syncedAccessToken: string | undefined;

// Shared for the same reason: whichever mounted consumer's effect actually
// ends up making the request, every consumer's isLoading should reflect it —
// not just the one that happened to fire first.
const syncingStore = createStore(false);

export const useIsSyncing = () => syncingStore.useValue();
export const isSyncInProgress = () => syncingStore.get();

// This module-level dedup/state would otherwise leak between test cases.
export const __resetSyncedAccessTokenForTests = () => {
	syncedAccessToken = undefined;
	syncingStore.reset();
};

// Runs at most once per distinct access token — called by the synced
// watchlist hook whenever it sees an authenticated user, which
// covers both a fresh sign-in (the popup resolving flips auth state) and a
// session restored on load (new tab, page refresh). Fails open: if the sync
// request errors (network, DynamoDB, etc.), local storage is left as-is and
// simply gets another chance later — a failed sync never blocks sign-in or
// the app being usable.
export async function syncWatchlistOnSignIn(accessToken: string): Promise<void> {
	if (accessToken === syncedAccessToken) return;
	syncedAccessToken = accessToken;
	syncingStore.set(true);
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
			// body above) was taken before this async round trip — a remote
			// write for a film added around the same time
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
		syncingStore.set(false);
	}
}
