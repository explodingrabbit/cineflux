'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/cognito/client';
import type { WatchProviders } from '@/lib/tmdb/film';
import { flattenWatchProviders, getWatchlist, isProvidersStale, setFilmProviders } from '@/lib/watchlist';
import { putWatchlistEntryRemote } from './remoteWrites';

// Session-only memory of which films' provider fetch failed recently — not
// persisted, so it resets on reload, but keeps a single broken lookup (bad
// filmId, a TMDB outage) from hot-looping the background refresh below
// instead of making room for the rest of the watchlist. A fresh page load
// (or a region change, which clears isProvidersStale's own reason to skip
// it) gets another chance.
const failedProviderFetchIds = new Set<number>();

export const __resetFailedProviderFetchesForTests = () => {
	failedProviderFetchIds.clear();
};

// One unit of the background provider refresh: finds a single entry whose
// provider snapshot is missing, stale, or for the wrong region and refreshes
// it via the same public, region-aware route the film page itself already
// uses for this. Returns whether it did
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
// true. `enabled` lets a caller hold off starting this — and resolving
// `region` in the first place — until the watchlist filters have actually
// been opened once, so a visitor who never touches them is never prompted
// for location on every page load.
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
