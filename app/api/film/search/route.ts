import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { searchFilms } from '@/lib/tmdb/search';

export const GET = async (req: NextRequest) => {
	const { searchParams } = new URL(req.url);
	const query = searchParams.get('q');
	const year = searchParams.get('year');
	
	try {
		const result = await searchFilms({ 
			query: query || '', 
			year: year || undefined 
		});
		
		return NextResponse.json(result, { status: 200 });
	}
	catch(error) {
		return serverErrorResponse(req, 'Failed to search', error);
	}
};
