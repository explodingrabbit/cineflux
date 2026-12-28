import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import type { ResolvedPathFilm } from '@/components/PathFilmCard';
import { readCachedFilmPaths, readSavedSuggestionRow, writeSavedSuggestionRow } from '@/lib/cache/browser';
import { fetchFilmPaths, fetchFilmRecommendations, fetchSavedFilmPaths } from '@/lib/film-detail-fetchers';
import { findTmdbMatch } from '@/lib/film-search-match';
import { localDayKey } from '@/lib/daily-order';
import type { FilmSuggestions, RecommendedFilm } from '@/lib/suggestions/types';
import {
	chooseSources,
	FALLBACK_PER_SEED,
	mergeSuggestions,
	pickSeeds,
	resolvedToRecommended,
	themeCandidates,
	type SeedPool,
	type SeedRef,
	type WatchlistSuggestion,
} from '@/lib/suggestions/watchlist-suggestions';
import { withoutWatched } from '@/lib/watchlist/merge';
import { watchlistEntryFromSuggestion, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import type { SetWatchStatus } from './useJustWatchedFilms';

type PerSeed = SeedPool[];

const fetchFallbackFilms = async (seed: SeedRef): Promise<RecommendedFilm[]> => {
	const { films } = await fetchFilmRecommendations(['film-recommendations', String(seed.filmId)]);
	return films.slice(0, FALLBACK_PER_SEED);
};

// Settles to [] for a seed whose fetch fails, so one failure drops that
// seed rather than the whole row.
const fallbackFilmsOrNone = (seed: SeedRef) => fetchFallbackFilms(seed).catch(error => {
	console.warn(`Dropping suggestions from "${seed.title}" — recommendations fetch failed`, error);
	return [];
});

const findSavedSuggestions = async (seeds: SeedRef[]) => {
	const saved = new Map<number, FilmSuggestions>();
	for (const seed of seeds) {
		const cached = readCachedFilmPaths(String(seed.filmId));
		if (cached) saved.set(seed.filmId, cached);
	}

	let savedLookup: 'ok' | 'failed' = 'ok';
	const unknown = seeds.filter(seed => !saved.has(seed.filmId));
	if (unknown.length > 0) {
		try {
			const films = await fetchSavedFilmPaths(unknown.map(seed => String(seed.filmId)));
			for (const [filmId, suggestions] of Object.entries(films)) saved.set(Number(filmId), suggestions);
		} catch (error) {
			console.warn('Saved-suggestions lookup failed; no cold generation this visit', error);
			savedLookup = 'failed';
		}
	}
	return { saved, savedLookup };
};

// Each seed's pool is its saved (or freshly generated) thematic suggestions,
// resolved to TMDB films, or else its TMDB recommendations. At most one
// generation runs, and the fallback fetches don't wait for it.
const loadSuggestionPools = async (
	seeds: SeedRef[],
	exclude: { title: string; year: number | null }[],
	day: string
): Promise<PerSeed> => {
	const { saved, savedLookup } = await findSavedSuggestions(seeds);
	const { coldSeed, fallbackSeeds } = chooseSources(seeds, new Set(saved.keys()), savedLookup);

	console.info(
		`[film-suggestions] watchlist suggestions: ${saved.size} of ${seeds.length} seeds saved, `
		+ (coldSeed ? `cold generation for "${coldSeed.title}" (id ${coldSeed.filmId})` : 'no cold generation')
	);

	const fallbackFilms = new Map<number, Promise<RecommendedFilm[]>>(
		fallbackSeeds.map(seed => [seed.filmId, fallbackFilmsOrNone(seed)])
	);
	const themed = new Map(saved);

	if (coldSeed) {
		try {
			themed.set(coldSeed.filmId, await fetchFilmPaths(['film-paths', String(coldSeed.filmId)]));
		} catch (error) {
			console.warn(`Cold generation for "${coldSeed.title}" failed; using its recommendations instead`, error);
			fallbackFilms.set(coldSeed.filmId, fallbackFilmsOrNone(coldSeed));
		}
	}

	const candidates = themeCandidates(
		seeds
			.filter(seed => themed.has(seed.filmId))
			.map(seed => ({ seed, groups: themed.get(seed.filmId)!.groups })),
		exclude,
		day
	);
	const matches = await Promise.allSettled(
		candidates.map(candidate => findTmdbMatch({ title: candidate.title, release_year: candidate.releaseYear }))
	);
	const resolved = candidates.flatMap((candidate, index) => {
		const match = matches[index];
		const film = match.status === 'fulfilled' && match.value ? resolvedToRecommended(match.value) : null;
		return film ? [{ film, seeds: candidate.seeds }] : [];
	});

	return Promise.all(seeds.map(async seed => {
		const fallback = fallbackFilms.get(seed.filmId);
		if (fallback) return { seed, films: await fallback, fallback: true };
		const films = resolved
			.filter(({ seeds: candidateSeeds }) => candidateSeeds.some(s => s.filmId === seed.filmId))
			.map(({ film }) => film);
		return { seed, films };
	}));
};

// The landing page's Suggested row: suggestions seeded from a daily random
// sample of the films the user has watched and of those still unwatched, saved
// for the rest of the day, and onStatusChange for the row's own cards, which passes each change on to
// setWatchStatus. That must be the plain watchlist setter, not the grid's
// just-watched one: a suggestion was never queued, so marking it watched
// mustn't hold it in the grid as unwatched.
// `enabled` lets this be mounted unconditionally; nothing is fetched while
// it's false.
export function useWatchlistSuggestions(
	watchlist: WatchlistEntry[],
	enabled: boolean,
	setWatchStatus: SetWatchStatus,
	watchedThisVisitIds: ReadonlySet<number>
) {
	// Films added from the row on this visit. They join the watchlist
	// straight away, but stay out of the seeds — so an added suggestion
	// keeps its slot in the row (rather than vanishing from it, as a film now
	// on the watchlist) and the row doesn't refetch or reshuffle around it
	// as a new seed.
	const [addedFromSuggestions, setAddedFromSuggestions] = useState<ReadonlySet<number>>(new Set());
	const seedSource = useMemo(() => {
		if (addedFromSuggestions.size === 0) return watchlist;
		const listedBefore = watchlist.filter(entry => !addedFromSuggestions.has(entry.filmId));
		// Only films added here are left: seed from those rather than show
		// no suggestions at all.
		return listedBefore.length > 0 ? listedBefore : watchlist;
	}, [watchlist, addedFromSuggestions]);

	// Fixed for the visit, so one that runs past midnight keeps its seeds.
	const [day] = useState(() => localDayKey(new Date()));

	// The day's saved row, used only if every film it was seeded from is still
	// on the list. Decided once on mount, so the row can't change under the
	// visitor, and a refresh shows the same films rather than new ones.
	const [savedRow] = useState(() => {
		const row = readSavedSuggestionRow(day);
		const listed = new Set(watchlist.map(entry => entry.filmId));
		return row && row.seeds.every(seed => listed.has(seed.filmId)) ? row : null;
	});
	const restoredRow = enabled ? savedRow : null;

	// Films marked watched on this visit are picked as if still unwatched, so
	// marking one keeps the seeds (and the SWR key) as they were: nothing
	// refetches and no generation starts under the visitor.
	const pickedSeeds = useMemo(() => pickSeeds(seedSource.map(entry => {
		if (!watchedThisVisitIds.has(entry.filmId)) return entry;
		return withoutWatched(entry);
	}), day), [seedSource, watchedThisVisitIds, day]);
	const seeds = restoredRow ? restoredRow.seeds : pickedSeeds;

	const { data: perSeed, isLoading } = useSWR<PerSeed>(
		enabled && !restoredRow && seeds.length > 0 ? ['watchlist-suggestions', ...seeds.map(s => s.filmId)] : null,
		() => loadSuggestionPools(seeds, seedSource.map(({ title, year }) => ({ title, year })), day),
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Exclusions are applied here by id, over the live watchlist (less films
	// added from the row, see above) — so adding/removing a film elsewhere
	// re-filters without refetching. The fetcher's title match only saves
	// lookups. Only a change to the seed set itself refetches. A saved row is
	// only ever filtered this way, never topped up.
	const suggestions: WatchlistSuggestion[] = useMemo(() => {
		const exclude = new Set(seedSource.map(e => e.filmId));
		if (restoredRow) return restoredRow.suggestions.filter(({ film }) => !exclude.has(film.id));
		return perSeed ? mergeSuggestions(perSeed, exclude, day) : [];
	}, [perSeed, seedSource, restoredRow, day]);

	// Saved once per seed set, when its row is first computed. Saving on every
	// change would write rows topped up after the visitor added films. An
	// empty row isn't saved, so the next visit tries again.
	const savedSeedKey = useRef<string | null>(null);
	useEffect(() => {
		if (!perSeed) return;
		const seedKey = seeds.map(seed => seed.filmId).join(',');
		if (savedSeedKey.current === seedKey) return;
		savedSeedKey.current = seedKey;
		if (suggestions.length > 0) writeSavedSuggestionRow({ day, seeds, suggestions });
	}, [perSeed, day, seeds, suggestions]);

	const onStatusChange = useCallback((film: ResolvedPathFilm, next: WatchStatus | undefined, fullEntry?: WatchlistEntry) => {
		setAddedFromSuggestions(prev => {
			if ((next !== undefined) === prev.has(film.id)) return prev;
			const updated = new Set(prev);
			if (next === undefined) updated.delete(film.id);
			else updated.add(film.id);
			return updated;
		});
		setWatchStatus(film.id, next, () => fullEntry ?? watchlistEntryFromSuggestion(film));
	}, [setWatchStatus]);

	return { seeds, suggestions, isLoading, onStatusChange };
}
