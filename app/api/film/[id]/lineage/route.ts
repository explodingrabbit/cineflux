import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { generateFilmLineageWithSeries } from '@/lib/suggestions';

export type { FilmLineageResponse } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/lineage'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmLineageWithSeries(id);
		return NextResponse.json(result);
	} catch (error) {
		return serverErrorResponse(request, 'Failed to generate film lineage', error);
	}
}
