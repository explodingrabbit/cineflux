import { getFilmData } from '@/lib/tmdb/film';
import { generateThematicAndEchoesGroups } from './generators/thematic';
import { getCachedFilmPaths, putCachedFilmPaths } from '@/lib/dynamodb/film-paths-cache';
import type { FilmSuggestions } from './types';

export async function generateFilmSuggestions(movieId: string): Promise<FilmSuggestions> {
	const cached = await getCachedFilmPaths(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);

	const [groups] = await Promise.all([
		generateThematicAndEchoesGroups(movie, credits),
		// Add future generators as additional entries here, then flatten
		// their SuggestionGroup[] results together below.
	]);

	const result: FilmSuggestions = { movie: movie.title, groups };

	await putCachedFilmPaths(movieId, result);
	return result;
}
