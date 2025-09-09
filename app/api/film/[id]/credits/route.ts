import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/tmdb/client';

type RouteParams = {
	params: {
		id: string;
	}
}

export const dynamic = 'force-static';

export const GET = async (_req: NextRequest, { params }: RouteParams) => {
	const { id } = params;
	if (!id || !/^\d+$/.test(id)) {
		return NextResponse.json({ error: 'Invalid film id' }, { status: 400 });
	}

	// Prefer typed client with bearer token when available
	const client = createClient();
	try {
		const { data, error, response } = await client.GET('/3/movie/{movie_id}/credits', {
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
		return NextResponse.json({ error: 'Failed to fetch film credits', details: String(error) }, { status: 500 });
	}
}
