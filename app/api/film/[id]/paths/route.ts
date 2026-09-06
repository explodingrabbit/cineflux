// app/api/film/[id]/paths/route.ts
import { NextResponse } from 'next/server';
import { generateFilmSuggestions } from '@/lib/suggestions/film-suggestions';

export type { FilmSuggestions } from '@/lib/suggestions/suggestion-types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/paths'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmSuggestions(id);
		return NextResponse.json(result);
	} catch (error) {
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to generate film suggestions' },
			{ status: 500 }
		);
	}
}
