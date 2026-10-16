import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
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
		return serverErrorResponse(request, 'Failed to fetch film recommendations', error);
	}
}
