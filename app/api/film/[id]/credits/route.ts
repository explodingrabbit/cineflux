import { NextResponse, type NextRequest } from 'next/server';
import { getMovieCredits, type Credits } from '@/lib/tmdb/movie';

// Re-export types for API consumers
export type { Credits };

export const GET = async (_req: NextRequest, { params }: RouteContext<'/api/film/[id]/credits'>) => {
	const { id } = await params;
	
	try {
		const credits = await getMovieCredits(id);
		return NextResponse.json(credits, { status: 200 });
	} catch (error) {
		console.error('Error fetching movie credits:', error);
		
		if (error instanceof Error && error.message === 'Invalid film id') {
			return NextResponse.json({ error: 'Invalid film id' }, { status: 400 });
		}
		
		return NextResponse.json(
			{ 
				error: 'Failed to fetch film credits', 
				details: error instanceof Error ? error.message : String(error) 
			}, 
			{ status: 500 }
		);
	}
}
