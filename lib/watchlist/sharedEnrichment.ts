'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createStore } from '@/lib/createStore';
import { createOnceEachSerialQueue } from '@/lib/serialQueue';
import type { WatchProviders } from '@/lib/tmdb/film';
import { flattenWatchProviders, type FilmTone, type WatchlistEntry, type WatchlistProvider } from '@/lib/watchlist';
import { sharedFilmToEntry, type SharedFilm, type SharedFilmProviders } from './shared';

// Scores and providers for a shared list live here and in page state only,
// never in the visitor's own watchlist.

// Module-level, so scores fetched earlier in the visit are still there when
// Back returns to the page.
const sharedTones = createStore<ReadonlyMap<number, FilmTone>>(new Map());
const toneQueue = createOnceEachSerialQueue<number>();

export const __resetSharedEnrichmentForTests = () => {
	sharedTones.reset();
	toneQueue.reset();
};

// Scores each film without one, through the route that scores a film nobody
// has scored before. A failure leaves the film unscored, without an error.
export function useSharedFilmTones(films: SharedFilm[] | undefined): ReadonlyMap<number, FilmTone> {
	const tones = sharedTones.useValue();

	useEffect(() => {
		if (!films) return;
		for (const film of films) {
			if (film.tone) continue;
			toneQueue.run(film.filmId, async () => {
				try {
					const res = await fetch(`/api/film/${film.filmId}/tone`);
					if (!res.ok) return;
					const data: { tone?: FilmTone } = await res.json();
					if (data.tone) sharedTones.set(new Map(sharedTones.get()).set(film.filmId, data.tone));
				} catch {
					// left unscored
				}
			});
		}
	}, [films]);

	return tones;
}

const NO_PROVIDERS: ReadonlyMap<number, WatchlistProvider[]> = new Map();

type ProvidersForRegion = { region: string; byFilmId: ReadonlyMap<number, WatchlistProvider[]> };

// Starts from the sharer's saved providers for this region, then looks up the
// rest one film at a time. Off until `enabled`, so the region lookup it needs
// waits until the visitor has a use for it.
export function useSharedFilmProviders(
	shareId: string,
	films: SharedFilm[] | undefined,
	enabled: boolean,
	region: string
): ReadonlyMap<number, WatchlistProvider[]> {
	const [result, setResult] = useState<ProvidersForRegion>({ region, byFilmId: NO_PROVIDERS });
	// Read when a refreshed list restarts the lookup, so it carries on from
	// what's already known instead of starting over.
	const latest = useRef(result);
	latest.current = result;

	const filmIdsKey = films?.map(film => film.filmId).join(',') ?? '';

	useEffect(() => {
		if (!enabled || !filmIdsKey) return;
		let cancelled = false;
		const filmIds = filmIdsKey.split(',').map(Number);
		const byFilmId = new Map(latest.current.region === region ? latest.current.byFilmId : NO_PROVIDERS);
		const publish = () => {
			if (!cancelled) setResult({ region, byFilmId: new Map(byFilmId) });
		};

		const load = async () => {
			if (filmIds.some(filmId => !byFilmId.has(filmId))) {
				try {
					const res = await fetch(`/api/shared/${shareId}/providers?region=${region}`);
					if (res.ok) {
						const data: { films: SharedFilmProviders } = await res.json();
						for (const [filmId, providers] of Object.entries(data.films)) byFilmId.set(Number(filmId), providers);
						publish();
					}
				} catch {
					// every film is looked up below instead
				}
			}

			for (const filmId of filmIds) {
				if (cancelled) return;
				if (byFilmId.has(filmId)) continue;
				try {
					const res = await fetch(`/api/film/${filmId}/watch-providers?region=${region}`);
					if (!res.ok) continue;
					const data: WatchProviders | null = await res.json();
					byFilmId.set(filmId, flattenWatchProviders(data));
					publish();
				} catch {
					// left without providers
				}
			}
		};
		load();

		return () => {
			cancelled = true;
		};
	}, [enabled, region, shareId, filmIdsKey]);

	return result.region === region ? result.byFilmId : NO_PROVIDERS;
}

type CachedEntry = {
	film: SharedFilm;
	addedAt: string;
	tone: FilmTone | undefined;
	providers: WatchlistProvider[] | undefined;
	entry: WatchlistEntry;
};

// The shared films as watchlist entries, so the filter, sort and count
// functions work on them unchanged. An entry keeps its identity until its own
// inputs change, so a score or providers arriving for one film re-renders
// only that film's card.
export function useSharedEntries(
	films: SharedFilm[] | undefined,
	tones: ReadonlyMap<number, FilmTone>,
	providers: ReadonlyMap<number, WatchlistProvider[]>
): WatchlistEntry[] {
	const cache = useRef(new Map<number, CachedEntry>());

	return useMemo(() => {
		if (!films) return [];
		const next = new Map<number, CachedEntry>();
		const entries = films.map((film, index) => {
			const base = sharedFilmToEntry(film, index, films.length);
			const tone = film.tone ?? tones.get(film.filmId);
			const filmProviders = providers.get(film.filmId);
			const cached = cache.current.get(film.filmId);
			let entry: WatchlistEntry;
			if (cached && cached.film === film && cached.addedAt === base.addedAt && cached.tone === tone && cached.providers === filmProviders) {
				entry = cached.entry;
			} else {
				entry = { ...base, ...(tone ? { tone } : {}), ...(filmProviders ? { providers: filmProviders } : {}) };
			}
			next.set(film.filmId, { film, addedAt: base.addedAt, tone, providers: filmProviders, entry });
			return entry;
		});
		cache.current = next;
		return entries;
	}, [films, tones, providers]);
}
