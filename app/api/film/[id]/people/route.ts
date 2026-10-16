import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { generateFilmPeople } from '@/lib/suggestions';

export type { FilmPeople } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/people'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmPeople(id);
		return NextResponse.json(result);
	} catch (error) {
		return serverErrorResponse(request, 'Failed to generate film people', error);
	}
}
