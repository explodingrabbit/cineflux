import { createClient } from './client';
import type { paths } from '@/types/tmdb.v4';

export type PopularFilmsResult = paths['/3/movie/popular']['get']['responses'][200]['content']['application/json'];

export async function getPopularFilms(): Promise<PopularFilmsResult> {
	const client = await createClient();

	const { data, error, response } = await client.GET('/3/movie/popular', {
		params: {
			query: { language: 'en-US', page: 1, region: 'AU' }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return data;
}
