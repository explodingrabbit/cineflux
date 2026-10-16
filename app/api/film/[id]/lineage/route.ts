import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { generateFilmLineage } from '@/lib/suggestions';

export type { FilmLineage } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/lineage'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmLineage(id);
		return NextResponse.json(result);
	} catch (error) {
		return serverErrorResponse(request, 'Failed to generate film lineage', error);
	}
}
