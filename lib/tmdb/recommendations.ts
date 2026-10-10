import { createClient } from '@/lib/tmdb/client';

// Only the fields lib/suggestions/recommendations.ts actually reads — the
// generated type for this endpoint is Record<string, never> (untyped), so
// this is declared by hand rather than derived from it.
export type RawRecommendation = {
	id: number;
	title?: string;
	release_date?: string;
	poster_path?: string | null;
	vote_average: number;
	vote_count: number;
	genre_ids?: number[];
	adult: boolean;
};

/**
 * Fetches page 1 (up to 20 films) of TMDB's recommendations for a film.
 */
export async function getFilmRecommendations(filmId: number): Promise<RawRecommendation[]> {
	const client = await createClient();

	const { data, error, response } = await client.GET('/3/movie/{movie_id}/recommendations', {
		params: { path: { movie_id: filmId } },
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return ((data as { results?: unknown[] }).results ?? []) as RawRecommendation[];
}
