import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { generateFilmSuggestions } from '@/lib/suggestions';

export type { FilmSuggestions } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/paths'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmSuggestions(id);
		return NextResponse.json(result);
	} catch (error) {
		return serverErrorResponse(request, 'Failed to generate film suggestions', error);
	}
}
