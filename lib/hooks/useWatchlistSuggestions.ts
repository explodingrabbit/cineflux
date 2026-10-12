import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { fetchFilmRecommendations } from '@/lib/film-detail-fetchers';
import type { RecommendedFilm } from '@/lib/suggestions/types';
import {
	mergeSuggestions,
	pickSeeds,
	type SeedRef,
	type WatchlistSuggestion,
} from '@/lib/suggestions/watchlist-suggestions';
import { watchlistEntryFromSuggestion, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
import type { SetWatchStatus } from './useGridWatchStatus';

type PerSeed = { seed: SeedRef; films: RecommendedFilm[] }[];

// A seed whose fetch fails is dropped, not fatal — the others still
// produce suggestions, and if every one fails this resolves to [] (the
// section just doesn't render).
const fetchPerSeed = async (seeds: SeedRef[]): Promise<PerSeed> => {
	const settled = await Promise.allSettled(
		seeds.map(seed => fetchFilmRecommendations(['film-recommendations', String(seed.filmId)]))
	);
	const perSeed: PerSeed = [];
	settled.forEach((result, index) => {
		if (result.status === 'rejected') {
			console.warn(`Dropping suggestions from "${seeds[index].title}" — recommendations fetch failed`, result.reason);
			return;
		}
		perSeed.push({ seed: seeds[index], films: result.value.films });
	});
	return perSeed;
};

// The landing page's Suggested row (see WatchlistSuggestions): suggestions
// seeded from the watchlist, and onStatusChange for the row's own cards,
// which passes each change on to changeStatus. `enabled` lets this be
// mounted unconditionally; nothing is fetched while it's false.
export function useWatchlistSuggestions(watchlist: WatchlistEntry[], enabled: boolean, changeStatus: SetWatchStatus) {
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

	const seeds = useMemo(() => pickSeeds(seedSource), [seedSource]);

	const { data: perSeed, isLoading } = useSWR<PerSeed>(
		enabled && seeds.length > 0 ? ['watchlist-suggestions', ...seeds.map(s => s.filmId)] : null,
		() => fetchPerSeed(seeds),
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Exclusions are applied here, over the live watchlist (less films added
	// from the row, see above), rather than in the fetcher — so adding/removing
	// a film elsewhere re-filters without refetching. Only a change to the
	// seed set itself refetches.
	const suggestions: WatchlistSuggestion[] = useMemo(
		() => (perSeed ? mergeSuggestions(perSeed, new Set(seedSource.map(e => e.filmId))) : []),
		[perSeed, seedSource]
	);

	const onStatusChange = (film: RecommendedFilm, next: WatchStatus | undefined) => {
		setAddedFromSuggestions(prev => {
			if ((next !== undefined) === prev.has(film.id)) return prev;
			const updated = new Set(prev);
			if (next === undefined) updated.delete(film.id);
			else updated.add(film.id);
			return updated;
		});
		changeStatus(film.id, next, () => watchlistEntryFromSuggestion(film));
	};

	return { seeds, suggestions, isLoading, onStatusChange };
}
