import { NextResponse } from 'next/server';
import { generateFilmLineage } from '@/lib/suggestions/lineage';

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
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to generate film lineage' },
			{ status: 500 }
		);
	}
}
