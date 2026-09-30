import { NextResponse } from 'next/server';
import { generateFilmTone } from '@/lib/watchlist/tone';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/tone'>
) {
	const { id } = await params;

	try {
		const tone = await generateFilmTone(id);
		return NextResponse.json({ tone });
	} catch (error) {
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to score film tone' },
			{ status: 500 }
		);
	}
}
