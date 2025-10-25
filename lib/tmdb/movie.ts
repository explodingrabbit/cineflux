import { createClient } from '@/lib/tmdb/client';

// Types for movie data
export type FilmDetails = {
	id: number;
	title: string;
	overview: string;
	poster_path: string | null;
	backdrop_path: string | null;
	release_date: string;
	vote_average: number;
	vote_count: number;
	runtime: number;
	genres: Array<{
		id: number;
		name: string;
	}>;
	production_companies: Array<{
		id: number;
		name: string;
		logo_path: string | null;
	}>;
	spoken_languages: Array<{
		english_name: string;
		iso_639_1: string;
		name: string;
	}>;
	status: string;
	tagline: string;
}

export type CrewMember = {
	id: number;
	name: string;
	job: string;
	department: string;
	profile_path: string | null;
}

export type CastMember = {
	id: number;
	name: string;
	character: string;
	profile_path: string | null;
	order: number;
}

export type Credits = {
	cast: CastMember[];
	crew: CrewMember[];
}

/**
 * Fetches movie details from TMDB API
 */
export async function getMovieDetails(movieId: string): Promise<FilmDetails> {
	if (!movieId || !/^\d+$/.test(movieId)) {
		throw new Error('Invalid film id');
	}

	const client = createClient();
	
	const { data, error, response } = await client.GET('/3/movie/{movie_id}', {
		params: {
			path: { movie_id: Number(movieId) }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return data as FilmDetails;
}

/**
 * Fetches movie credits from TMDB API
 */
export async function getMovieCredits(movieId: string): Promise<Credits> {
	if (!movieId || !/^\d+$/.test(movieId)) {
		throw new Error('Invalid film id');
	}

	const client = createClient();
	
	const { data, error, response } = await client.GET('/3/movie/{movie_id}/credits', {
		params: {
			path: { movie_id: Number(movieId) }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return data as Credits;
}

/**
 * Fetches both movie details and credits in parallel
 */
export async function getMovieData(movieId: string): Promise<{
	movie: FilmDetails;
	credits: Credits;
}> {
	const [movie, credits] = await Promise.all([
		getMovieDetails(movieId),
		getMovieCredits(movieId)
	]);

	return { movie, credits };
}
