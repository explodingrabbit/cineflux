import type { TmdbSearchResult } from '@/lib/film-search-match';
import { normalizeTitle } from '@/lib/tmdb/normalize-title';
import type { WatchlistEntry } from '@/lib/watchlist';
import { isEligibleTmdbFilm, weightedRating } from './tmdb-ranking';
import { sortSuggestionGroups, type RecommendedFilm, type SuggestionGroup } from './types';

// Client-safe (no server-only import) — builds the landing page's single
// Suggested row from each seed's thematic suggestions, or its TMDB
// recommendations where it has none.

export type SeedRef = { filmId: number; title: string; watched: boolean };
export type WatchlistSuggestion = { film: RecommendedFilm; seeds: SeedRef[] };

export const MAX_SEEDS = 5;
export const MAX_SUGGESTIONS = 6;
export const RESOLVE_LIMIT = 12;
export const FALLBACK_PER_SEED = 6;

const byRecency = (key: 'watchedAt' | 'addedAt') => (a: WatchlistEntry, b: WatchlistEntry) =>
	b[key]!.localeCompare(a[key]!) || a.filmId - b.filmId;

// Watched films first, as the strongest taste signal, then the newest added
// to fill any remaining slots. Watched state only orders the seeds; it never
// filters what gets suggested.
export const pickSeeds = (watchlist: WatchlistEntry[], max: number = MAX_SEEDS): SeedRef[] => {
	const watched = watchlist.filter(entry => entry.watchedAt).sort(byRecency('watchedAt'));
	const unwatched = watchlist.filter(entry => !entry.watchedAt).sort(byRecency('addedAt'));
	return [...watched, ...unwatched]
		.slice(0, max)
		.map(({ filmId, title, watchedAt }) => ({ filmId, title, watched: Boolean(watchedAt) }));
};

// Years within one either way still match, since the AI's years aren't
// always right, but a same-titled remake decades later is a different film.
export const isSameFilm = (
	a: { title: string; year: number | null },
	b: { title: string; year: number | null }
): boolean =>
	normalizeTitle(a.title) === normalizeTitle(b.title)
	&& (a.year === null || b.year === null || Math.abs(a.year - b.year) <= 1);

const parseYear = (year: string): number | null => {
	const parsed = parseInt(year, 10);
	return Number.isNaN(parsed) ? null : parsed;
};

export type ThemeCandidate = {
	title: string;
	releaseYear: string;
	seeds: SeedRef[];
};

// Ranks AI-suggested titles before any are looked up, so only the best
// `limit` cost a search. A film's position is its index in its seed's
// flattened groups. Sorting on position before seed order means one seed's
// long list can't use up every lookup.
export const themeCandidates = (
	perSeed: { seed: SeedRef; groups: SuggestionGroup[] }[],
	exclude: { title: string; year: number | null }[],
	limit: number = RESOLVE_LIMIT
): ThemeCandidate[] => {
	const byKey = new Map<string, ThemeCandidate & { position: number; firstSeedIndex: number }>();

	perSeed.forEach(({ seed, groups }, seedIndex) => {
		const films = sortSuggestionGroups(groups).flatMap(group => group.films);
		const seenForSeed = new Set<string>();

		films.forEach((film, position) => {
			const key = `${normalizeTitle(film.title)}|${film.release_year}`;
			if (seenForSeed.has(key)) return;
			seenForSeed.add(key);

			const year = parseYear(film.release_year);
			if (exclude.some(excluded => isSameFilm(excluded, { title: film.title, year }))) return;

			const existing = byKey.get(key);
			if (existing) {
				existing.seeds.push(seed);
				existing.position = Math.min(existing.position, position);
			} else {
				byKey.set(key, { title: film.title, releaseYear: film.release_year, seeds: [seed], position, firstSeedIndex: seedIndex });
			}
		});
	});

	return [...byKey.values()]
		.sort((a, b) => (
			b.seeds.length - a.seeds.length
			|| a.position - b.position
			|| a.firstSeedIndex - b.firstSeedIndex
		))
		.slice(0, limit)
		.map(({ title, releaseYear, seeds }) => ({ title, releaseYear, seeds }));
};

// `savedIds` are seeds with thematic suggestions in the browser or the
// server cache. 'failed' means the server lookup threw, so which seeds are
// saved is unknown; a generation then never runs, because it might
// duplicate one that already exists.
export const chooseSources = (
	seeds: SeedRef[],
	savedIds: ReadonlySet<number>,
	savedLookup: 'ok' | 'failed'
): { themeSeeds: SeedRef[]; coldSeed: SeedRef | null; fallbackSeeds: SeedRef[] } => {
	const themeSeeds = seeds.filter(seed => savedIds.has(seed.filmId));
	const coldSeed = savedLookup === 'ok' && themeSeeds.length === 0 ? seeds[0] ?? null : null;
	const fallbackSeeds = seeds.filter(seed => !savedIds.has(seed.filmId) && seed !== coldSeed);
	return { themeSeeds, coldSeed, fallbackSeeds };
};

// Seed exclusion happens by id in mergeSuggestions, so no seed id is passed
// to the eligibility check here.
export const resolvedToRecommended = (match: TmdbSearchResult, today: Date = new Date()): RecommendedFilm | null => {
	if (!isEligibleTmdbFilm(match, 0, today.toISOString().slice(0, 10))) return null;
	return {
		id: match.id,
		title: match.title!,
		release_year: match.release_date!.slice(0, 4),
		poster_path: match.poster_path!,
		vote_average: match.vote_average,
		vote_count: match.vote_count,
	};
};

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

const seedTitleList = new Intl.ListFormat('en-AU', { style: 'long', type: 'conjunction' });

export const suggestionReason = ({ seeds }: WatchlistSuggestion): string => {
	if (seeds.length === 1) {
		const [seed] = seeds;
		return seed.watched ? `Because you watched ${seed.title}` : `Because you added ${seed.title}`;
	}
	return `Fits ${seeds.length} of your films: ${seedTitleList.format(seeds.map(seed => seed.title))}`;
};
