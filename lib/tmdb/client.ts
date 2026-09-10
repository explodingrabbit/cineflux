import createOpenapiClient from 'openapi-fetch';
import type { paths } from '@/types/tmdb.v4';
import { getParameter } from '@/lib/ssm/params';

export const createClient = async () => {
	const token = await getParameter('/cineflux/tmdb-access-token');

	return createOpenapiClient<paths>({
		baseUrl: 'https://api.themoviedb.org',
		headers: {
			accept: 'application/json',
			authorization: `Bearer ${token}`
		}
	});
}