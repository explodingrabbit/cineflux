import type { TmdbSearchResult } from '@/lib/film-search-match';
import { normalizeTitle } from '@/lib/tmdb/normalize-title';
import type { WatchlistEntry } from '@/lib/watchlist';
import { inDailyOrder } from '@/lib/daily-order';
import { isEligibleTmdbFilm, weightedRating } from './tmdb-ranking';
import type { RecommendedFilm, SuggestionGroup } from './types';

// Client-safe (no server-only import) — builds the landing page's single
// Suggested row from each seed's thematic suggestions, or its TMDB
// recommendations where it has none.

export type SeedRef = { filmId: number; title: string; watched: boolean };
export type WatchlistSuggestion = { film: RecommendedFilm; seeds: SeedRef[] };
// The day's computed row, kept so a refresh shows the same films. `day` is a
// local date key.
export type SavedSuggestionRow = { day: string; seeds: SeedRef[]; suggestions: WatchlistSuggestion[] };

export const MAX_SEEDS = 20;
export const MAX_UNWATCHED_SEEDS = 8;
export const MAX_SUGGESTIONS = 18;
export const RESOLVE_LIMIT = 20;
export const FALLBACK_PER_SEED = 6;
// Each TMDB fallback is a request, unlike a saved seed's cache read, so only
// this many unsaved seeds get one.
export const MAX_FALLBACK_SEEDS = 5;
// TMDB recommendations are popularity-driven and carry no thematic link, so
// they get a few places in the row at most.
export const MAX_FALLBACK_SUGGESTIONS = 5;
// Below this many thematic films the fallback cap is lifted, so a thin
// thematic result doesn't leave the row nearly empty.
export const MIN_THEMED_FOR_FALLBACK_CAP = 5;
// No one film of the user's can account for more than this many suggestions
// on its own, so a single seed with a long list can't take over the row. A
// suggestion that several of their films share is never cut.
export const MAX_SOLO_SUGGESTIONS_PER_SEED = 4;
// Weighted-rating floor for a film to be suggested at all. Above it, films
// are picked in a daily random order rather than best rated first, so the
// row isn't made up of the most acclaimed (and so best known) films.
export const MIN_SUGGESTION_RATING = 6.5;
// A film with more TMDB votes than this is treated as well known. Only so
// many of them fit in the row, which leaves room for films the user is less
// likely to have heard of.
export const WELL_KNOWN_MIN_VOTES = 10_000;
export const MAX_WELL_KNOWN_SUGGESTIONS = 5;
export const MAX_REASON_TITLES = 3;

// Watched films lead, so the seed that may get a generation is a watched film
// whenever there is one. Within each kind the seeds are a random sample that
// stays the same all day, so older films can seed the row too. Unwatched films
// are capped so a long watchlist can't crowd out the watched ones, and either
// kind takes up slots the other leaves unused. Watched state only orders the
// seeds; it never filters what gets suggested.
export const pickSeeds = (watchlist: WatchlistEntry[], day: string, max: number = MAX_SEEDS): SeedRef[] => {
	const filmKey = (entry: WatchlistEntry) => String(entry.filmId);
	const watched = inDailyOrder(watchlist.filter(entry => entry.watchedAt), day, filmKey);
	const unwatched = inDailyOrder(watchlist.filter(entry => !entry.watchedAt), day, filmKey);
	const unwatchedCount = Math.min(unwatched.length, Math.max(MAX_UNWATCHED_SEEDS, max - watched.length));
	const watchedCount = Math.min(watched.length, max - unwatchedCount);
	return [...watched.slice(0, watchedCount), ...unwatched.slice(0, unwatchedCount)]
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
// `limit` cost a search. A title suggested for more seeds ranks first. Ties
// fall to a random order that holds for the day, so the AI's own ordering
// doesn't decide which titles make the cut and the row varies from day to
// day.
export const themeCandidates = (
	perSeed: { seed: SeedRef; groups: SuggestionGroup[] }[],
	exclude: { title: string; year: number | null }[],
	day: string,
	limit: number = RESOLVE_LIMIT
): ThemeCandidate[] => {
	const byKey = new Map<string, ThemeCandidate>();

	for (const { seed, groups } of perSeed) {
		const seenForSeed = new Set<string>();

		for (const film of groups.flatMap(group => group.films)) {
			const key = `${normalizeTitle(film.title)}|${film.release_year}`;
			if (seenForSeed.has(key)) continue;
			seenForSeed.add(key);

			const year = parseYear(film.release_year);
			if (exclude.some(excluded => isSameFilm(excluded, { title: film.title, year }))) continue;

			const existing = byKey.get(key);
			if (existing) existing.seeds.push(seed);
			else byKey.set(key, { title: film.title, releaseYear: film.release_year, seeds: [seed] });
		}
	}

	// The sort is stable, so candidates suggested for as many seeds keep their
	// daily order.
	return inDailyOrder([...byKey.entries()], day, ([key]) => key)
		.sort(([, a], [, b]) => b.seeds.length - a.seeds.length)
		.slice(0, limit)
		.map(([, candidate]) => candidate);
};

// `savedIds` are seeds with thematic suggestions in the browser or the
// server cache. 'failed' means the server lookup threw, so which seeds are
// saved is unknown; a generation then never runs, because it might
// duplicate one that already exists.
export const chooseSources = (
	seeds: SeedRef[],
	savedIds: ReadonlySet<number>,
	savedLookup: 'ok' | 'failed'
): { coldSeed: SeedRef | null; fallbackSeeds: SeedRef[] } => {
	const coldSeed = savedLookup === 'ok' && !seeds.some(seed => savedIds.has(seed.filmId)) ? seeds[0] ?? null : null;
	const fallbackSeeds = seeds
		.filter(seed => !savedIds.has(seed.filmId) && seed !== coldSeed)
		.slice(0, MAX_FALLBACK_SEEDS);
	return { coldSeed, fallbackSeeds };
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

export type SeedPool = {
	seed: SeedRef;
	films: RecommendedFilm[];
	// True for TMDB recommendations; absent means thematic suggestions.
	fallback?: boolean;
};

export type MergeLimits = {
	limit?: number;
	maxFallback?: number;
	minThemed?: number;
	maxPerSeed?: number;
	minRating?: number;
	maxWellKnown?: number;
};

// Films below `minRating` (weighted) are left out. The rest are ranked by how
// many of the user's films recommend them, then in a random order that holds
// for the day, so the order is stable between renders and visits. At most
// `maxWellKnown` well-known films are kept, and the row is left shorter
// rather than topped up with more. A film that only TMDB recommends counts
// against `maxFallback`; one a thematic pool also suggests does not. That cap
// only applies once `minThemed` thematic films are available, counted after
// each seed's own limit is applied.
export const mergeSuggestions = (
	perSeed: SeedPool[],
	excludeIds: Set<number>,
	day: string,
	{
		limit = MAX_SUGGESTIONS,
		maxFallback = MAX_FALLBACK_SUGGESTIONS,
		minThemed = MIN_THEMED_FOR_FALLBACK_CAP,
		maxPerSeed = MAX_SOLO_SUGGESTIONS_PER_SEED,
		minRating = MIN_SUGGESTION_RATING,
		maxWellKnown = MAX_WELL_KNOWN_SUGGESTIONS,
	}: MergeLimits = {}
): WatchlistSuggestion[] => {
	const byId = new Map<number, WatchlistSuggestion & { fallbackOnly: boolean }>();

	for (const { seed, films, fallback = false } of perSeed) {
		for (const film of films) {
			if (excludeIds.has(film.id)) continue;
			const existing = byId.get(film.id);
			if (existing) {
				if (!existing.seeds.some(s => s.filmId === seed.filmId)) existing.seeds.push(seed);
				if (!fallback) existing.fallbackOnly = false;
			} else {
				byId.set(film.id, { film, seeds: [seed], fallbackOnly: fallback });
			}
		}
	}

	const aboveFloor = [...byId.values()]
		.filter(({ film }) => weightedRating(film.vote_average, film.vote_count) >= minRating);
	// The sort is stable, so films recommended by as many seeds keep their
	// daily order.
	const ranked = inDailyOrder(aboveFloor, day, ({ film }) => String(film.id))
		.sort((a, b) => b.seeds.length - a.seeds.length);

	// Before the per-seed limit, so a well-known film that is cut doesn't use
	// up one of its seed's places.
	let wellKnownCount = 0;
	const withinWellKnownLimit = ranked.filter(({ film }) => {
		if (film.vote_count <= WELL_KNOWN_MIN_VOTES) return true;
		wellKnownCount++;
		return wellKnownCount <= maxWellKnown;
	});

	const soloCounts = new Map<number, number>();
	const withinSeedLimit = withinWellKnownLimit.filter(({ seeds }) => {
		if (seeds.length > 1) return true;
		const count = (soloCounts.get(seeds[0].filmId) ?? 0) + 1;
		soloCounts.set(seeds[0].filmId, count);
		return count <= maxPerSeed;
	});

	const themedCount = withinSeedLimit.filter(entry => !entry.fallbackOnly).length;
	const fallbackAllowed = themedCount >= minThemed ? maxFallback : Infinity;
	const picked: WatchlistSuggestion[] = [];
	let fallbackCount = 0;
	for (const { film, seeds, fallbackOnly } of withinSeedLimit) {
		if (picked.length >= limit) break;
		if (fallbackOnly) {
			if (fallbackCount >= fallbackAllowed) continue;
			fallbackCount++;
		}
		picked.push({ film, seeds });
	}
	return picked;
};

const seedTitleList = new Intl.ListFormat('en-AU', { style: 'long', type: 'conjunction' });

export const suggestionReason = ({ seeds }: WatchlistSuggestion): string => {
	if (seeds.length === 1) {
		const [seed] = seeds;
		return seed.watched ? `Because you watched ${seed.title}` : `Because you added ${seed.title}`;
	}
	// A single hidden title is named rather than counted.
	const hidden = seeds.length > MAX_REASON_TITLES + 1 ? seeds.length - MAX_REASON_TITLES : 0;
	const titles = seeds.slice(0, hidden ? MAX_REASON_TITLES : seeds.length).map(seed => seed.title);
	if (hidden) titles.push(`${hidden} more`);
	return `Similar to ${seeds.length} of your films: ${seedTitleList.format(titles)}`;
};
