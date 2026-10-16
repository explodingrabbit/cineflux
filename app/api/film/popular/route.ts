import { NextResponse } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getPopularFilms } from '@/lib/tmdb/popular';

export const GET = async (req: Request) => {
	try {
		const result = await getPopularFilms();
		return NextResponse.json(result, { status: 200 });
	}
	catch (error) {
		return serverErrorResponse(req, 'Failed to fetch popular films', error);
	}
};
