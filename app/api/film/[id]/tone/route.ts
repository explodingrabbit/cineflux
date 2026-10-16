import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { generateFilmTone } from '@/lib/tone/score';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/tone'>
) {
	const { id } = await params;

	try {
		const tone = await generateFilmTone(id);
		return NextResponse.json({ tone });
	} catch (error) {
		return serverErrorResponse(request, 'Failed to score film tone', error);
	}
}
