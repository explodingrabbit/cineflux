import createOpenapiClient from 'openapi-fetch';
import type { paths } from '@/types/tmdb.v4';

export const createClient = () => {
	const token = process.env.TMDB_ACCESS_TOKEN;
	if (!token) throw new Error('TMDB_ACCESS_TOKEN is not configured');

	return createOpenapiClient<paths>({
		baseUrl: 'https://api.themoviedb.org',
		headers: {
			accept: 'application/json',
			authorization: `Bearer ${token}`
		}
	});
}