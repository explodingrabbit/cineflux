import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getFilmCredits, type Credits } from '@/lib/tmdb/film';

export type { Credits };

export const GET = async (req: NextRequest, { params }: RouteContext<'/api/film/[id]/credits'>) => {
	const { id } = await params;
	
	try {
		const credits = await getFilmCredits(id);
		return NextResponse.json(credits, { status: 200 });
	} catch (error) {		
		return serverErrorResponse(req, 'Failed to fetch film credits', error);
	}
}
