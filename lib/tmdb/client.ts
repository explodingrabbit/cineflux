import 'server-only';
import createOpenapiClient from 'openapi-fetch';
import type { paths } from '@/types/tmdb.v4';
import { getParameter, SSM_PARAMS } from '@/lib/ssm';

export const createClient = async () => {
	const token = await getParameter(SSM_PARAMS.TMDB_ACCESS_TOKEN);

	return createOpenapiClient<paths>({
		baseUrl: 'https://api.themoviedb.org',
		headers: {
			accept: 'application/json',
			authorization: `Bearer ${token}`
		}
	});
}