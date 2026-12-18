'use client';

import useSWR from 'swr';
import type { SharedFilm } from '@/lib/watchlist/shared';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';

export class SharedWatchlistNotFoundError extends Error {
	constructor() {
		super('Shared watchlist not found');
		this.name = 'SharedWatchlistNotFoundError';
	}
}

const fetchSharedFilms = async ([, shareId]: readonly [string, string]): Promise<SharedFilm[]> => {
	const res = await fetch(`/api/shared/${shareId}`);
	if (res.status === 404) throw new SharedWatchlistNotFoundError();
	if (!res.ok) throw new Error(`Failed to load shared watchlist: ${res.status}`);
	const data: { films: SharedFilm[] } = await res.json();
	return data.films;
};

// Loaded afresh each time the page is opened, never while it's open, so films
// don't move while people are choosing. Back to the page shows the list
// already loaded straight away, so the browser can restore the scroll
// position, and refreshes it quietly.
export function useSharedWatchlist(shareId: string) {
	return useSWR(['shared-watchlist', shareId] as const, fetchSharedFilms, {
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
		shouldRetryOnError: false,
	});
}

export type OwnWatchlistLink = { href: string; label: string; shortLabel: string };

// The way back to the visitor's own list, or undefined until it's known
// whether they have one: it's only known in the browser, once any sign-in
// sync has settled.
export function useOwnWatchlistLink(): OwnWatchlistLink | undefined {
	const { watchlist, isLoading } = useSyncedWatchlist();
	if (isLoading) return undefined;
	if (watchlist.length > 0) return { href: '/', label: 'Go to your watchlist', shortLabel: 'Go to yours' };
	return { href: '/', label: 'Start your own watchlist', shortLabel: 'Start your own' };
}
