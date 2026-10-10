import 'server-only';
import { getFilmData } from '@/lib/tmdb/film';
import { getFilmRecommendations } from '@/lib/tmdb/recommendations';
import { generateThematicGroups } from './generators/thematic';
import { generateLineageGroups } from './generators/lineage';
import { generatePeopleGroups } from './generators/people';
import { curateRecommendations } from './recommendations';
import { getCachedFilmPaths, putCachedFilmPaths, getCachedFilmLineage, putCachedFilmLineage } from '@/lib/cache/dynamodb';
import type { FilmSuggestions, FilmLineage, FilmPeople, FilmRecommendations } from './types';

export async function generateFilmSuggestions(movieId: string): Promise<FilmSuggestions> {
	const cached = await getCachedFilmPaths(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);

	const [groups] = await Promise.all([
		generateThematicGroups(movie, credits),
		// Add future generators as additional entries here, then flatten
		// their SuggestionGroup[] results together below.
	]);

	const result: FilmSuggestions = { movie: movie.title, groups };

	await putCachedFilmPaths(movieId, result);
	return result;
}

// Kept separate from generateFilmSuggestions rather than folded into its
// Promise.all — Lineage is fetched lazily on tab-open, not upfront
// alongside Thematic, so it needs its own entry point and its own cache.
export async function generateFilmLineage(movieId: string): Promise<FilmLineage> {
	const cached = await getCachedFilmLineage(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);
	const groups = await generateLineageGroups(movie, credits);
	const result: FilmLineage = { movie: movie.title, groups };

	await putCachedFilmLineage(movieId, result);
	return result;
}

// No film-level cache read/write here, unlike the two above — People has no
// OpenAI call to avoid re-running, and the per-person DynamoDB cache (see
// lib/cache/dynamodb.ts) already makes a repeat request to the same film
// cheap: every group it'd rebuild is itself a cache hit.
export async function generateFilmPeople(movieId: string): Promise<FilmPeople> {
	const { film: movie, credits } = await getFilmData(movieId);
	const groups = await generatePeopleGroups(movie, credits);
	return { movie: movie.title, groups };
}

// For the landing page's small-watchlist suggestions. No film-level cache,
// same as generateFilmPeople — one cheap TMDB call, no OpenAI, and the
// browser cache (lib/cache/browser.ts) already absorbs repeat visits.
export async function generateFilmRecommendations(movieId: string): Promise<FilmRecommendations> {
	const startedAt = Date.now();
	const filmId = Number(movieId);
	const raw = await getFilmRecommendations(filmId);
	const films = curateRecommendations(raw, { seedFilmId: filmId });

	console.info(
		`[film-suggestions] recommendations for ${filmId}: ${films.length} of ${raw.length} kept in ${Date.now() - startedAt}ms`
	);

	return { filmId, films };
}
