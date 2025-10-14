import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/tmdb/client';

// Types for this API route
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

export const dynamic = 'force-static';

export const GET = async (_req: NextRequest, { params }: RouteContext<'/api/film/[id]'>) => {
	const { id } = await params;
	if (!id || !/^\d+$/.test(id)) {
		return NextResponse.json({ error: 'Invalid film id' }, { status: 400 });
	}

	// Prefer typed client with bearer token when available
	const client = createClient();
	try {
		const { data, error, response } = await client.GET('/3/movie/{movie_id}', {
			params: {
				path: { movie_id: Number(id) }
			}
		});
		if (error) {
			const status = (response as Response | undefined)?.status ?? 502;
			return NextResponse.json({ error: 'Upstream TMDB error', details: error }, { status });
		}
		return NextResponse.json(data, { status: 200 });
	} catch (error) {
		return NextResponse.json({ error: 'Failed to fetch film', details: String(error) }, { status: 500 });
	}
}


