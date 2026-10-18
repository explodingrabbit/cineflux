'use client';

import { authFetch } from '@/lib/api-fetch';
import { createKeyedSerialQueue } from '@/lib/serialQueue';
import {
	getWatchlistRecords,
	mergeIntoWatchlist,
	setFilmGenres,
	setFilmRuntime,
	setFilmTone,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { isLive } from './merge';

// putWatchlistEntryRemote is used for every write — add, remove,
// markWatched/markUnwatched, and the provider refresh — all to the same row.
// The PUT route reads the row's existing tone once, then writes; if two of
// these overlap for the same filmId (e.g. "Mark as watched" clicked right
// after "Add to watchlist", before its tone-scoring round trip lands), both
// requests can see no tone yet, and whichever write lands last wins outright
// — silently dropping the other's tone. Chaining per filmId so a call only
// starts once every earlier one for that filmId has actually landed closes
// that race (and stops it double-scoring the same film in the process).
export const filmWriteQueue = createKeyedSerialQueue<number>();

// Fire-and-forget and fail-open: the local mutation has already happened by the time these are called, so a
// failed request here just means the account copy is stale until the next
// successful call — never something to surface to the user or retry inline.
// Every write sends the whole record — watchedAt present or not, removedAt
// for a removal — and the PUT route resolves it against the stored row, so no
// separate endpoint is needed for watched state or removal.
export function putWatchlistEntryRemote(accessToken: string, entry: WatchlistEntry): Promise<void> {
	return filmWriteQueue.run(entry.filmId, async () => {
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
					// region itself only ever resolves in the browser) rather than
					// by the PUT route, so they ride through here instead of being
					// deliberately left off this body the way tone/genres/runtime are.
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
			// than waiting on a later sign-in sync.
			if (stored.tone) setFilmTone(entry.filmId, stored.tone);
			if (stored.genres) setFilmGenres(entry.filmId, stored.genres);
			if (typeof stored.runtime === 'number') setFilmRuntime(entry.filmId, stored.runtime);
		} catch {
			// fail open, as above
		}
	});
}
