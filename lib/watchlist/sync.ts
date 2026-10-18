'use client';

import { useCallback, useEffect } from 'react';
import { useAuth } from '@/lib/cognito/client';
import {
	isInWatchlist as isInStoredWatchlist,
	useWatchlist,
	type WatchlistEntry,
	type WatchStatus,
} from '@/lib/watchlist';
import { backfillWatchlistEntryIfMissing, sweepMissingTones } from './enrichment';
import { putWatchlistEntryRemote } from './remoteWrites';
import { isSyncInProgress, syncWatchlistOnSignIn, useIsSyncing } from './signInSync';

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
	const isSyncing = useIsSyncing();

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
	// cache itself — reading the live syncing flag, not
	// isLoading: on the render where auth resolves, the effect above has only
	// just started that sync, which this render's isLoading can't reflect.
	useEffect(() => {
		if (auth.isLoading || isSyncInProgress()) return;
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
	// the mutations themselves. buildEntry is only
	// called when the film actually needs adding, so a caller can defer
	// assembling a full entry until then.
	//
	// Reads the store directly rather than through the hook's isInWatchlist,
	// which changes with every watchlist update, so this keeps its identity
	// and callers can memoise on it.

	const setWatchStatus = useCallback((filmId: number, next: WatchStatus | undefined, buildEntry: () => WatchlistEntry) => {
		if (next === undefined) {
			removeFromWatchlist(filmId);
			return;
		}
		if (!isInStoredWatchlist(filmId)) {
			// A fresh add is already unwatched (see addToWatchlist), so only
			// 'watched' needs a second write.
			addToWatchlist(buildEntry());
			if (next === 'watched') markWatched(filmId);
			return;
		}
		if (next === 'watched') markWatched(filmId);
		else markUnwatched(filmId);
	}, [addToWatchlist, removeFromWatchlist, markWatched, markUnwatched]);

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
