import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getCachedFilmTone } from '@/lib/cache/dynamodb';
import type { WatchlistEntry } from '@/lib/watchlist';
import type { SharedFilm } from '@/lib/watchlist/shared';
import { isShareId } from '@/lib/watchlist/shareId';
import { querySharedEntries } from '@/lib/watchlist/shares';
import { NO_STORE, sharedLinkNotFound } from './responses';

// Field by field rather than a spread: an entry round-trips every attribute on
// its row, so a spread would publish whatever gets added to it later.
const toSharedFilm = (entry: WatchlistEntry): SharedFilm => ({
	filmId: entry.filmId,
	title: entry.title,
	year: entry.year,
	posterPath: entry.posterPath,
	...(entry.genres ? { genres: entry.genres } : {}),
	...(typeof entry.runtime === 'number' ? { runtime: entry.runtime } : {}),
	...(entry.tone ? { tone: entry.tone } : {}),
});

export const GET = async (req: NextRequest, { params }: RouteContext<'/api/shared/[shareId]'>) => {
	const { shareId } = await params;
	if (!isShareId(shareId)) return sharedLinkNotFound();

	try {
		const entries = await querySharedEntries(shareId);
		if (!entries) return sharedLinkNotFound();

		// Cache reads only, never a fresh OpenAI call, which would hold up the
		// whole list. The page scores what's still missing itself.
		const films = await Promise.all(entries.map(async entry => {
			if (entry.tone) return toSharedFilm(entry);
			const tone = await getCachedFilmTone(String(entry.filmId));
			return toSharedFilm(tone ? { ...entry, tone } : entry);
		}));

		return NextResponse.json({ films }, { status: 200, headers: NO_STORE });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to load shared watchlist', error);
	}
};
