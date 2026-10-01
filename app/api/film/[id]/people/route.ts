import { NextResponse } from 'next/server';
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
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to generate film people' },
			{ status: 500 }
		);
	}
}
