import { useMemo } from 'react';
import useSWR from 'swr';
import { fetchFilmRecommendations } from '@/lib/film-detail-fetchers';
import type { RecommendedFilm } from '@/lib/suggestions/types';
import {
	mergeSuggestions,
	pickSeeds,
	type SeedRef,
	type WatchlistSuggestion,
} from '@/lib/suggestions/watchlist-suggestions';
import type { WatchlistEntry } from '@/lib/watchlist';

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

// `enabled` lets this be mounted unconditionally; nothing is fetched while
// it's false.
export function useWatchlistSuggestions(watchlist: WatchlistEntry[], enabled: boolean) {
	const seeds = useMemo(() => pickSeeds(watchlist), [watchlist]);

	const { data: perSeed, isLoading } = useSWR<PerSeed>(
		enabled && seeds.length > 0 ? ['watchlist-suggestions', ...seeds.map(s => s.filmId)] : null,
		() => fetchPerSeed(seeds),
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Exclusions are applied here, over the live watchlist, rather than in
	// the fetcher — so adding/removing a film elsewhere re-filters without
	// refetching. Only a change to the seed set itself refetches.
	const suggestions: WatchlistSuggestion[] = useMemo(
		() => (perSeed ? mergeSuggestions(perSeed, new Set(watchlist.map(e => e.filmId))) : []),
		[perSeed, watchlist]
	);

	return { seeds, suggestions, isLoading };
}
