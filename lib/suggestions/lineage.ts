import { getFilmData } from '@/lib/tmdb/film';
import { generateLineageGroups } from './generators/lineage';
import { getCachedFilmLineage, putCachedFilmLineage } from '@/lib/cache/dynamodb';
import type { FilmLineage } from './types';

export async function generateFilmLineage(movieId: string): Promise<FilmLineage> {
	const cached = await getCachedFilmLineage(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);
	const groups = await generateLineageGroups(movie, credits);
	const result: FilmLineage = { movie: movie.title, groups };

	await putCachedFilmLineage(movieId, result);
	return result;
}
