import { NextResponse } from 'next/server';
import { getPopularFilms } from '@/lib/tmdb/popular';

export const GET = async () => {
	try {
		const result = await getPopularFilms();
		return NextResponse.json(result, { status: 200 });
	}
	catch (error) {
		return NextResponse.json(
			{
				error: 'Failed to fetch popular films',
				details: error instanceof Error ? error.message : String(error)
			},
			{ status: 500 }
		);
	}
};
