import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getFilmDetails, type FilmDetails } from '@/lib/tmdb/film';

export type { FilmDetails };

export const GET = async (req: NextRequest, { params }: RouteContext<'/api/film/[id]'>) => {
	const { id } = await params;
	
	try {
		const film = await getFilmDetails(id);
		return NextResponse.json(film, { status: 200 });
	} catch (error) {		
		return serverErrorResponse(req, 'Failed to fetch film', error);
	}
}


