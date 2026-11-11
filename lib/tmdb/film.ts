import { createClient } from '@/lib/tmdb/client';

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
	imdb_id: string | null;
	wikidata_id: string | null;
	// The film's series or franchise; null when it belongs to none.
	belongs_to_collection: {
		id: number;
		name: string;
		poster_path: string | null;
		backdrop_path: string | null;
	} | null;
}

export type WatchProvider = {
	provider_id: number;
	provider_name: string;
	logo_path: string | null;
	display_priority: number;
}

export type WatchProviders = {
	link?: string;
	flatrate?: WatchProvider[];
	free?: WatchProvider[];
	ads?: WatchProvider[];
	rent?: WatchProvider[];
	buy?: WatchProvider[];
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

export async function getFilmDetails(filmId: string): Promise<FilmDetails> {
	if (!filmId || !/^\d+$/.test(filmId)) {
		throw new Error('Invalid film id');
	}

	const client = await createClient();

	const { data, error, response } = await client.GET('/3/movie/{movie_id}', {
		params: {
			path: { movie_id: Number(filmId) },
			query: { append_to_response: 'external_ids' }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	// append_to_response isn't modeled in the generated response type, so external_ids
	// (and the wikidata_id within it) need a manual cast.
	const { external_ids, ...film } = data as unknown as Omit<FilmDetails, 'wikidata_id'> & {
		external_ids?: { wikidata_id?: string | null };
	};

	return { ...film, wikidata_id: external_ids?.wikidata_id ?? null };
}

export async function getFilmCredits(filmId: string): Promise<Credits> {
	if (!filmId || !/^\d+$/.test(filmId)) {
		throw new Error('Invalid film id');
	}

	const client = await createClient();

	const { data, error, response } = await client.GET('/3/movie/{movie_id}/credits', {
		params: {
			path: { movie_id: Number(filmId) }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return data as Credits;
}

export async function getWatchProviders(filmId: string, region: string): Promise<WatchProviders | null> {
	if (!filmId || !/^\d+$/.test(filmId)) {
		throw new Error('Invalid film id');
	}

	const client = await createClient();

	const { data, error, response } = await client.GET('/3/movie/{movie_id}/watch/providers', {
		params: {
			path: { movie_id: Number(filmId) }
		}
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return data.results?.[region as keyof typeof data.results] as WatchProviders | undefined ?? null;
}

export async function getFilmData(filmId: string): Promise<{
	film: FilmDetails;
	credits: Credits;
}> {
	const [film, credits] = await Promise.all([
		getFilmDetails(filmId),
		getFilmCredits(filmId)
	]);

	return { film, credits };
}
