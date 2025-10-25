import { NextResponse, type NextRequest } from 'next/server';
import { getFilmDetails, type FilmDetails } from '@/lib/tmdb/film';

// Re-export types for API consumers
export type { FilmDetails };

export const GET = async (_req: NextRequest, { params }: RouteContext<'/api/film/[id]'>) => {
	const { id } = await params;
	
	try {
		const film = await getFilmDetails(id);
		return NextResponse.json(film, { status: 200 });
	} catch (error) {		
		return NextResponse.json(
			{ 
				error: 'Failed to fetch film', 
				details: error instanceof Error ? error.message : String(error) 
			}, 
			{ status: 500 }
		);
	}
}


