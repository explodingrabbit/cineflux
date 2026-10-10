import type { WatchlistEntry } from '@/lib/watchlist';
import { weightedRating } from './tmdb-ranking';
import type { RecommendedFilm } from './types';

// Client-safe (no server-only import) — merges each seed's already-curated
// TMDB recommendations into the landing page's single Suggested row.

export type SeedRef = { filmId: number; title: string };
export type WatchlistSuggestion = { film: RecommendedFilm; seeds: SeedRef[] };

export const MAX_SEEDS = 5;
export const MAX_SUGGESTIONS = 6;

// Most recently added first, watched or not (watched state never shapes
// suggestions). Ties by filmId so the pick is deterministic.
export const pickSeeds = (watchlist: WatchlistEntry[], max: number = MAX_SEEDS): SeedRef[] =>
	[...watchlist]
		.sort((a, b) => b.addedAt.localeCompare(a.addedAt) || a.filmId - b.filmId)
		.slice(0, max)
		.map(({ filmId, title }) => ({ filmId, title }));

// Films recommended by more of the user's films come first, then by
// weighted rating, then by first appearance — every tie is resolved, so the
// order is stable between renders and visits for the same inputs.
export const mergeSuggestions = (
	perSeed: { seed: SeedRef; films: RecommendedFilm[] }[],
	excludeIds: Set<number>,
	limit: number = MAX_SUGGESTIONS
): WatchlistSuggestion[] => {
	const byId = new Map<number, WatchlistSuggestion & { firstIndex: number }>();
	let nextIndex = 0;

	for (const { seed, films } of perSeed) {
		for (const film of films) {
			if (excludeIds.has(film.id)) continue;
			const existing = byId.get(film.id);
			if (existing) {
				if (!existing.seeds.some(s => s.filmId === seed.filmId)) existing.seeds.push(seed);
			} else {
				byId.set(film.id, { film, seeds: [seed], firstIndex: nextIndex++ });
			}
		}
	}

	return [...byId.values()]
		.sort((a, b) => (
			b.seeds.length - a.seeds.length
			|| weightedRating(b.film.vote_average, b.film.vote_count) - weightedRating(a.film.vote_average, a.film.vote_count)
			|| a.firstIndex - b.firstIndex
		))
		.slice(0, limit)
		.map(({ film, seeds }) => ({ film, seeds }));
};

export type SuggestionReason = { kind: 'single'; title: string } | { kind: 'multi'; count: number };

export const suggestionReason = ({ seeds }: WatchlistSuggestion): SuggestionReason =>
	seeds.length === 1 ? { kind: 'single', title: seeds[0].title } : { kind: 'multi', count: seeds.length };
