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
// The day's computed row, kept so a refresh shows the same films. `day` is a
// local date key.
export type SavedSuggestionRow = { day: string; seeds: SeedRef[]; suggestions: WatchlistSuggestion[] };

export const MAX_SEEDS = 20;
export const MAX_UNWATCHED_SEEDS = 8;
export const MAX_SUGGESTIONS = 20;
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
export const MAX_REASON_TITLES = 3;

export const localDayKey = (date: Date): string => (
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

// 32-bit FNV-1a.
const hashString = (text: string): number => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
};

// Puts films in a random order that holds for the day (`day` is any string
// that changes daily). Ranking each film by a hash of the day and its own id,
// rather than shuffling the list, means other films coming and going never
// reorder the rest.
const inDailyOrder = (entries: WatchlistEntry[], day: string): WatchlistEntry[] => entries
	.map(entry => ({ entry, rank: hashString(`${day}:${entry.filmId}`) }))
	.sort((a, b) => a.rank - b.rank || a.entry.filmId - b.entry.filmId)
	.map(({ entry }) => entry);

// Watched films lead, so the seed that may get a generation is a watched film
// whenever there is one. Within each kind the seeds are a random sample that
// stays the same all day, so older films can seed the row too. Unwatched films
// are capped so a long watchlist can't crowd out the watched ones, and either
// kind takes up slots the other leaves unused. Watched state only orders the
// seeds; it never filters what gets suggested.
export const pickSeeds = (watchlist: WatchlistEntry[], day: string, max: number = MAX_SEEDS): SeedRef[] => {
	const watched = inDailyOrder(watchlist.filter(entry => entry.watchedAt), day);
	const unwatched = inDailyOrder(watchlist.filter(entry => !entry.watchedAt), day);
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
	const fallbackSeeds = seeds
		.filter(seed => !savedIds.has(seed.filmId) && seed !== coldSeed)
		.slice(0, MAX_FALLBACK_SEEDS);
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
};

// Films recommended by more of the user's films come first, then by
// weighted rating, then by first appearance — every tie is resolved, so the
// order is stable between renders and visits for the same inputs. A film that
// only TMDB recommends counts against `maxFallback`; one a thematic pool also
// suggests does not. The cap only applies once `minThemed` thematic films are
// available, counted after each seed's own limit is applied.
export const mergeSuggestions = (
	perSeed: SeedPool[],
	excludeIds: Set<number>,
	{
		limit = MAX_SUGGESTIONS,
		maxFallback = MAX_FALLBACK_SUGGESTIONS,
		minThemed = MIN_THEMED_FOR_FALLBACK_CAP,
		maxPerSeed = MAX_SOLO_SUGGESTIONS_PER_SEED,
	}: MergeLimits = {}
): WatchlistSuggestion[] => {
	const byId = new Map<number, WatchlistSuggestion & { firstIndex: number; fallbackOnly: boolean }>();
	let nextIndex = 0;

	for (const { seed, films, fallback = false } of perSeed) {
		for (const film of films) {
			if (excludeIds.has(film.id)) continue;
			const existing = byId.get(film.id);
			if (existing) {
				if (!existing.seeds.some(s => s.filmId === seed.filmId)) existing.seeds.push(seed);
				if (!fallback) existing.fallbackOnly = false;
			} else {
				byId.set(film.id, { film, seeds: [seed], firstIndex: nextIndex++, fallbackOnly: fallback });
			}
		}
	}

	const ranked = [...byId.values()].sort((a, b) => (
		b.seeds.length - a.seeds.length
		|| weightedRating(b.film.vote_average, b.film.vote_count) - weightedRating(a.film.vote_average, a.film.vote_count)
		|| a.firstIndex - b.firstIndex
	));

	const soloCounts = new Map<number, number>();
	const withinSeedLimit = ranked.filter(({ seeds }) => {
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
