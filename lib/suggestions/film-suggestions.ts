import { getFilmData } from '@/lib/tmdb/film';
import { generateThematicGroups } from './generators/film-paths';
import { generateCanonicalGroup } from './generators/film-canonical';
import { getCachedFilmPaths, putCachedFilmPaths } from '@/lib/dynamodb/film-paths-cache';
import type { FilmSuggestions } from './suggestion-types';

export async function generateFilmSuggestions(movieId: string): Promise<FilmSuggestions> {
	const cached = await getCachedFilmPaths(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);

	const [thematicGroups, canonicalGroups] = await Promise.all([
		generateThematicGroups(movie, credits),
		generateCanonicalGroup(movie, credits),
	]);

	const groups = [...thematicGroups, ...canonicalGroups];

	const result: FilmSuggestions = { movie: movie.title, groups };

	await putCachedFilmPaths(movieId, result);
	return result;
}
