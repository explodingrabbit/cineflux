import { createClient } from './client';
import type { paths } from '@/types/tmdb.v4';

// Extract the response type from the TMDB API types
type MovieSearchResponse = paths['/3/search/movie']['get']['responses'][200]['content']['application/json'];

export interface SearchFilmsParams {
	query: string;
	year?: string;
}

export type SearchFilmsResult = MovieSearchResponse;

export async function searchFilms({ query, year }: SearchFilmsParams): Promise<SearchFilmsResult> {
	if (!query || query.trim().length === 0) {
		throw new Error('Query parameter "q" is required');
	}

	// Prefer typed client with bearer token when available
	const client = await createClient();
	
	const searchParams: {
		query: string;
		include_adult: boolean;
		language: string;
		page: number;
		year?: string;
	} = {
		query: query.trim(),
		include_adult: false,
		language: 'en-US',
		page: 1
	};

	// Add year parameter if provided
	if (year && year.trim().length > 0) {
		searchParams.year = year.trim();
	}

	const { data, error, response } = await client.GET('/3/search/movie', {
		params: {
			query: searchParams
		}
	});
	
	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}
	
	return data;
}
