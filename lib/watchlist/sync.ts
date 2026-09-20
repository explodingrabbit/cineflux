'use client';

import { useCallback, useEffect } from 'react';
import { authFetch } from '@/lib/api-fetch';
import { useAuth } from '@/lib/cognito/client';
import { getWatchlist, replaceWatchlist, useWatchlist, type WatchlistEntry } from '@/lib/watchlist';

// Module-level, not per-hook-instance: useSyncedWatchlist mounts in more than
// one place at once (e.g. WatchlistPanel and the film detail layout), and a
// restored session (opening a new tab while already signed in) has no single
// "sign-in" call site the way the sign-in popup flow does — every mounted
// consumer's effect fires independently, so this dedups them to one request
// per access token. Cleared on failure so a later attempt (new mount, next
// token refresh) gets another chance, matching the fail-open behavior below.
let syncedAccessToken: string | undefined;

// Test-only escape hatch, same rationale as __resetWatchlistForTests in
// ./index.ts: this module-level dedup would otherwise leak the "already
// synced" token between test cases. Not used by application code.
export const __resetSyncedAccessTokenForTests = () => {
	syncedAccessToken = undefined;
};

// Runs at most once per distinct access token — called explicitly right
// after the sign-in popup resolves, and from useSyncedWatchlist's effect so
// a session restored on load (new tab, page refresh) also gets synced.
// Fails open: if the sync request errors (network, DynamoDB, etc.), local
// storage is left as-is and simply gets another chance later — a failed
// sync never blocks sign-in or the app being usable.
export async function syncWatchlistOnSignIn(accessToken: string): Promise<void> {
	if (accessToken === syncedAccessToken) return;
	syncedAccessToken = accessToken;
	try {
		const res = await authFetch('/api/watchlist/sync', accessToken, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ entries: getWatchlist() }),
		});
		if (!res.ok) {
			syncedAccessToken = undefined;
			return;
		}

		const data: { entries?: WatchlistEntry[] } = await res.json();
		if (Array.isArray(data.entries)) replaceWatchlist(data.entries);
	} catch {
		// offline / request failed — local watchlist stays as the source of
		// truth until the next successful sign-in sync
		syncedAccessToken = undefined;
	}
}

// Fire-and-forget, fail-open exactly like syncWatchlistOnSignIn above: the
// local mutation has already happened by the time these are called, so a
// failed request here just means the account copy is stale until the next
// successful call — never something to surface to the user or retry inline.
export async function addToWatchlistRemote(accessToken: string, entry: WatchlistEntry): Promise<void> {
	try {
		await authFetch(`/api/watchlist/${entry.filmId}`, accessToken, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
			}),
		});
	} catch {
		// see syncWatchlistOnSignIn
	}
}

export async function removeFromWatchlistRemote(accessToken: string, filmId: number): Promise<void> {
	try {
		await authFetch(`/api/watchlist/${filmId}`, accessToken, { method: 'DELETE' });
	} catch {
		// see syncWatchlistOnSignIn
	}
}

// Composes the local watchlist store with remote sync so callers can mutate
// the watchlist without knowing whether the user is signed in — signed-out
// callers just get the local-only behavior of useWatchlist().
export function useSyncedWatchlist() {
	const auth = useAuth();
	const { watchlist, addToWatchlist: addLocal, removeFromWatchlist: removeLocal, isInWatchlist } = useWatchlist();

	// Covers a session that's already authenticated on mount (a restored
	// session in a new tab, or a page refresh) — the explicit sign-in flow
	// in WatchlistPanel only fires syncWatchlistOnSignIn for the popup path.
	useEffect(() => {
		if (auth.isAuthenticated && auth.user?.access_token) {
			syncWatchlistOnSignIn(auth.user.access_token);
		}
	}, [auth.isAuthenticated, auth.user?.access_token]);

	const addToWatchlist = useCallback((entry: WatchlistEntry) => {
		addLocal(entry);
		if (auth.isAuthenticated && auth.user?.access_token) {
			addToWatchlistRemote(auth.user.access_token, entry);
		}
	}, [addLocal, auth.isAuthenticated, auth.user?.access_token]);

	const removeFromWatchlist = useCallback((filmId: number) => {
		removeLocal(filmId);
		if (auth.isAuthenticated && auth.user?.access_token) {
			removeFromWatchlistRemote(auth.user.access_token, filmId);
		}
	}, [removeLocal, auth.isAuthenticated, auth.user?.access_token]);

	return { watchlist, isInWatchlist, addToWatchlist, removeFromWatchlist };
}
