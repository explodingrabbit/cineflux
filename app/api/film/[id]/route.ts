import { NextResponse, type NextRequest } from 'next/server';
import { getMovieDetails, type FilmDetails } from '@/lib/tmdb/movie';

// Re-export types for API consumers
export type { FilmDetails };

export const GET = async (_req: NextRequest, { params }: RouteContext<'/api/film/[id]'>) => {
	const { id } = await params;
	
	try {
		const movie = await getMovieDetails(id);
		return NextResponse.json(movie, { status: 200 });
	} catch (error) {
		console.error('Error fetching movie details:', error);
		
		if (error instanceof Error && error.message === 'Invalid film id') {
			return NextResponse.json({ error: 'Invalid film id' }, { status: 400 });
		}
		
		return NextResponse.json(
			{ 
				error: 'Failed to fetch film', 
				details: error instanceof Error ? error.message : String(error) 
			}, 
			{ status: 500 }
		);
	}
}


