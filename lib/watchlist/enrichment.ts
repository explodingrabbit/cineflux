'use client';

import { createSerialQueue } from '@/lib/serialQueue';
import type { FilmDetails } from '@/lib/tmdb/film';
import { getWatchlist, setFilmGenres, setFilmRuntime, setFilmTone, type FilmTone, type WatchlistEntry } from '@/lib/watchlist';
import { filmWriteQueue, putWatchlistEntryRemote } from './remoteWrites';

// The signed-out counterpart to the PUT route's server-side enrichment: a
// signed-out add gets no tone, genres, or runtime from anywhere else. Covers
// a click on the film page's "Add" before its own tone fetch has resolved
// (tone is the slowest of that page's fetches, being OpenAI-backed), and an
// add from somewhere with no film details to hand at all (a landing-page
// suggestion). Hits the same shared, cached /api/film/[id] routes the film
// page uses, so these are cheap cache reads in the common case — fail-open
// and fire-and-forget like putWatchlistEntryRemote, sharing its per-film
// write queue so a rapid re-add can't race itself.
export function backfillWatchlistEntryIfMissing(entry: WatchlistEntry): Promise<void> {
	const needsTone = !entry.tone;
	const needsDetails = !entry.genres || entry.runtime === undefined;
	if (!needsTone && !needsDetails) return Promise.resolve();
	return filmWriteQueue.run(entry.filmId, async () => {
		await Promise.all([
			needsTone && (async () => {
				try {
					const res = await fetch(`/api/film/${entry.filmId}/tone`);
					if (!res.ok) return;
					const data: { tone?: FilmTone } = await res.json();
					if (data.tone) setFilmTone(entry.filmId, data.tone);
				} catch {
					// fail open: the entry just stays without it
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
					// fail open: the entry just stays without it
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
const toneSweepQueue = createSerialQueue();

export const __resetToneSweepForTests = () => {
	toneSweptFilmIds.clear();
	toneSweepQueue.reset();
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
		toneSweepQueue.run(() => {
			// Re-read when its turn comes — an earlier write, or a sync that
			// landed meanwhile, may have filled or removed it since.
			const current = getWatchlist().find(e => e.filmId === entry.filmId);
			if (!current || current.tone) return;
			return accessToken ? putWatchlistEntryRemote(accessToken, current) : backfillWatchlistEntryIfMissing(current);
		});
	}
}
