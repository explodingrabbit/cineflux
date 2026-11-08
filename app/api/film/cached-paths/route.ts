import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getSavedFilmSuggestions } from '@/lib/suggestions';
import type { FilmSuggestions } from '@/lib/suggestions/types';
import { MAX_SEEDS } from '@/lib/suggestions/watchlist-suggestions';

const MAX_IDS = MAX_SEEDS;

export type SavedFilmPaths = { films: Record<string, FilmSuggestions> };

export const GET = async (req: NextRequest) => {
	const ids = [...new Set((req.nextUrl.searchParams.get('ids') ?? '').split(','))];
	if (ids.some(id => !/^\d+$/.test(id)) || ids.length > MAX_IDS) {
		return NextResponse.json({ error: 'Invalid ids' }, { status: 400 });
	}

	try {
		const films = await getSavedFilmSuggestions(ids);
		return NextResponse.json({ films } satisfies SavedFilmPaths);
	} catch (error) {
		return serverErrorResponse(req, 'Failed to read saved film suggestions', error);
	}
};
