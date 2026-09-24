import 'server-only';
import { getFilmData } from '@/lib/tmdb/film';
import { generateThematicGroups } from './generators/thematic';
import { generateLineageGroups } from './generators/lineage';
import { getCachedFilmPaths, putCachedFilmPaths, getCachedFilmLineage, putCachedFilmLineage } from '@/lib/cache/dynamodb';
import type { FilmSuggestions, FilmLineage } from './types';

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
