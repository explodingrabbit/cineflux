import { createClient } from './client';
import type { paths } from '@/types/tmdb.v4';

// Extract the response type from the TMDB API types
type MovieSearchResponse = paths['/3/search/movie']['get']['responses'][200]['content']['application/json'];

export interface SearchFilmsParams {
	query: string;
	year?: string;
}

export type SearchFilmsResult = {
	data: MovieSearchResponse;
	error?: never;
} | {
	data?: never;
	error: {
		message: string;
		status: number;
		details?: unknown;
	};
}

export async function searchFilms({ query, year }: SearchFilmsParams): Promise<SearchFilmsResult> {
	if (!query || query.trim().length === 0) {
		return {
			error: {
				message: 'Query parameter "q" is required',
				status: 400
			}
		};
	}

	// Prefer typed client with bearer token when available
	const client = createClient();
	try {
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
			return {
				error: {
					message: 'Upstream TMDB error',
					status,
					details: error
				}
			};
		}
		
		return { data };
	} catch (error) {
		return {
			error: {
				message: 'Failed to search films',
				status: 500,
				details: String(error)
			}
		};
	}
}
