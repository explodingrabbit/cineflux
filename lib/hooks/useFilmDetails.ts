'use client';

import useSWR, { preload } from 'swr';
import { fetchFilmData, fetchWatchProviders, fetchFilmTone, type FilmData } from '@/lib/film-detail-fetchers';
import type { WatchProviders } from '@/app/api/film/[id]/watch-providers/route';
import type { FilmDetails } from '@/app/api/film/[id]/route';
import { flattenWatchProviders, type WatchlistEntry } from '@/lib/watchlist';
import type { FilmTone } from '@/lib/tone';
import { readCachedRegion, useUserRegion } from './useUserRegion';

/**
 * A film's details, credits, watch providers and tone: everything its details
 * show, and nothing of its suggestions. Tone and watch providers fill in as
 * they arrive. Pass null to fetch nothing.
 */
export function useFilmDetails(filmId: string | null) {
	const { data: filmData, error: filmFetchError, isLoading } = useSWR<FilmData>(
		filmId ? ['film-details', filmId] : null,
		fetchFilmData,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	let error: string | null = null;
	if (filmFetchError) {
		error = filmFetchError instanceof Error ? filmFetchError.message : 'An error occurred';
	}

	const { region, loading: regionLoading } = useUserRegion();
	const { data: watchProviders } = useSWR<WatchProviders | null>(
		filmId && !regionLoading ? ['watch-providers', filmId, region] : null,
		fetchWatchProviders,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Tone is the slowest, OpenAI-backed piece, so it's fetched separately and
	// genres, poster and rating paint without waiting on it.
	const { data: toneData } = useSWR<{ tone: FilmTone }>(
		filmId ? ['film-tone', filmId] : null,
		fetchFilmTone,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);

	return {
		film: filmData?.film ?? null,
		directors: filmData?.credits.crew.filter(member => member.job === 'Director') ?? [],
		isLoading,
		error,
		region,
		watchProviders,
		tone: toneData?.tone ?? null,
	};
}

const preloaded = new Set<string>();
const preloadedDetails = new Map<string, Promise<FilmData>>();

const preloadOnce = (key: string, start: () => Promise<unknown>) => {
	if (preloaded.has(key)) return;
	preloaded.add(key);
	start().catch(() => preloaded.delete(key));
};

/**
 * Starts fetching what `useFilmDetails` will ask for, so a film's details are
 * there, or nearly, by the time they're shown, and returns the film's
 * details. Each piece is fetched once per page load, unless it fails: SWR's
 * own cache serves it after. `tone`: also score the film's tone, which can
 * cost a model call, so is left to a likely open rather than a hover.
 */
export function preloadFilmDetails(filmId: string, { tone = true } = {}): Promise<FilmData> {
	let details = preloadedDetails.get(filmId);
	if (!details) {
		details = preload(['film-details', filmId], fetchFilmData);
		preloadedDetails.set(filmId, details);
		details.catch(() => preloadedDetails.delete(filmId));
	}
	const region = readCachedRegion();
	if (region) preloadOnce(`providers:${filmId}:${region}`, () => preload(['watch-providers', filmId, region], fetchWatchProviders));
	if (tone) preloadOnce(`tone:${filmId}`, () => preload(['film-tone', filmId], fetchFilmTone));
	return details;
}

export const releaseYear = (releaseDate: string | null | undefined): number | null =>
	releaseDate ? new Date(releaseDate).getFullYear() : null;

/**
 * A complete watchlist entry from a film's loaded details. Tone and watch
 * providers are left off while they're still loading, and the watchlist's own
 * background refresh fills them in later.
 */
export function buildWatchlistEntry(
	film: FilmDetails,
	tone: FilmTone | null,
	watchProviders: WatchProviders | null | undefined,
	region: string
): WatchlistEntry {
	return {
		filmId: film.id,
		title: film.title,
		year: releaseYear(film.release_date),
		posterPath: film.poster_path,
		addedAt: new Date().toISOString(),
		genres: film.genres.map(genre => genre.name),
		runtime: film.runtime,
		...(tone ? { tone } : {}),
		...(watchProviders !== undefined ? {
			providers: flattenWatchProviders(watchProviders),
			providersRegion: region,
			providersFetchedAt: new Date().toISOString(),
		} : {}),
	};
}
