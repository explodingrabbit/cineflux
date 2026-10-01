import { createClient } from '@/lib/tmdb/client';

// Only the fields lib/suggestions/generators/people.ts actually reads from
// a crew credit — not the full raw TMDB shape (which also carries cast
// credits, popularity, overview, etc., none of which this project uses).
export type PersonMovieCredit = {
	id: number;
	title?: string;
	release_date?: string;
	poster_path?: string | null;
	backdrop_path?: string | null;
	vote_average: number;
	vote_count: number;
	genre_ids?: number[];
	adult: boolean;
	job?: string;
};

export type PersonMovieCredits = {
	crew: PersonMovieCredit[];
};

/**
 * Fetches a person's movie credits from TMDB. Only `crew` is modeled —
 * every caller of this (the People tab's filmography curation) cares about
 * what someone directed/wrote/shot/scored, never what they acted in.
 */
export async function getPersonMovieCredits(personId: number): Promise<PersonMovieCredits> {
	const client = await createClient();

	const { data, error, response } = await client.GET('/3/person/{person_id}/movie_credits', {
		params: { path: { person_id: personId } },
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return { crew: (data.crew ?? []) as PersonMovieCredit[] };
}
