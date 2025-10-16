import { NextResponse, type NextRequest } from 'next/server';
import { searchFilms } from '@/lib/tmdb/search';

export const dynamic = 'force-dynamic';

export const GET = async (req: NextRequest) => {
	const { searchParams } = new URL(req.url);
	const query = searchParams.get('q');
	const year = searchParams.get('year');
	
	const result = await searchFilms({ 
		query: query || '', 
		year: year || undefined 
	});
	
	if ('error' in result && result.error) {
		return NextResponse.json({ error: result.error.message, details: result.error.details }, { status: result.error.status });
	}
	
	return NextResponse.json(result.data, { status: 200 });
};
