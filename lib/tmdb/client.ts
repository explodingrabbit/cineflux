import createOpenapiClient from 'openapi-fetch';
import type { paths } from '@/types/tmdb.v4';

const token = process.env.NEXT_PUBLIC_TMDB_ACCESS_TOKEN;

export const createClient = () => {
	if (!token) throw new Error('NEXT_PUBLIC_TMDB_ACCESS_TOKEN is not configured');

	return createOpenapiClient<paths>({
		baseUrl: 'https://api.themoviedb.org',
		headers: {
			accept: 'application/json',
			authorization: `Bearer ${token}`
		}
	});
}