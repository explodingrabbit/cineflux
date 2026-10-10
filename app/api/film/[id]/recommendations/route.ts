import { NextResponse } from 'next/server';
import { generateFilmRecommendations } from '@/lib/suggestions';

export type { FilmRecommendations } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/recommendations'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmRecommendations(id);
		return NextResponse.json(result);
	} catch (error) {
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to fetch film recommendations' },
			{ status: 500 }
		);
	}
}
