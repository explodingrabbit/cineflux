import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/tmdb/client';

export const dynamic = 'force-dynamic';

export const GET = async (req: NextRequest) => {
	const { searchParams } = new URL(req.url);
	const query = searchParams.get('q');
	
	if (!query || query.trim().length === 0) {
		return NextResponse.json({ error: 'Query parameter "q" is required' }, { status: 400 });
	}

	// Prefer typed client with bearer token when available
	const client = createClient();
	try {
		const { data, error, response } = await client.GET('/3/search/movie', {
			params: {
				query: {
					query: query.trim(),
					include_adult: false,
					language: 'en-US',
					page: 1
				}
			}
		});
		
		if (error) {
			const status = (response as Response | undefined)?.status ?? 502;
			return NextResponse.json({ error: 'Upstream TMDB error', details: error }, { status });
		}
		
		return NextResponse.json(data, { status: 200 });
	} catch (error) {
		return NextResponse.json({ error: 'Failed to search films', details: String(error) }, { status: 500 });
	}
};
