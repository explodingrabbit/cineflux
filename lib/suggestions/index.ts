import { getFilmData } from '@/lib/tmdb/film';
import { generateThematicAndEchoesGroups } from './generators/thematic';
import { generateCanonicalGroup } from './generators/canonical';
import { getCachedFilmPaths, putCachedFilmPaths } from '@/lib/dynamodb/film-paths-cache';
import type { FilmSuggestions } from './types';

export async function generateFilmSuggestions(movieId: string): Promise<FilmSuggestions> {
	const cached = await getCachedFilmPaths(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);

	const [{ thematicGroups, echoesGroup }, canonicalGroups] = await Promise.all([
		generateThematicAndEchoesGroups(movie, credits),
		generateCanonicalGroup(movie, credits),
	]);

	// Rough trust gradient top to bottom: thematic, then strict canonical
	// when it exists (rare, high-confidence), then echoes last — it's always
	// present and explicitly the least rigorous section.
	const groups = [...thematicGroups, ...canonicalGroups, echoesGroup];

	const result: FilmSuggestions = { movie: movie.title, groups };

	await putCachedFilmPaths(movieId, result);
	return result;
}
