// app/api/film/[id]/paths/route.ts
import { NextResponse } from 'next/server';
import { generateFilmPaths, type FilmPaths } from '@/lib/film-paths';

export type { FilmPaths };

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/paths'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmPaths(id);
		return NextResponse.json(result);
	} catch (error) {
		console.error('Error generating film paths:', error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to generate film paths' },
			{ status: 500 }
		);
	}
}
