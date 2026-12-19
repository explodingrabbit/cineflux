import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { isProvidersStale } from '@/lib/watchlist/providers';
import type { SharedFilmProviders } from '@/lib/watchlist/shared';
import { isShareId } from '@/lib/watchlist/shareId';
import { querySharedWatchlist } from '@/lib/watchlist/shares';
import { NO_STORE, sharedLinkNotFound } from '../responses';

const REGION_PATTERN = /^[A-Z]{2}$/;

// The sharer's saved providers for the viewer's region, so the page only has
// to look up the rest itself. Never fetches from TMDB, and never sends the
// region or fetch date back.
export const GET = async (req: NextRequest, { params }: RouteContext<'/api/shared/[shareId]/providers'>) => {
	const { shareId } = await params;
	const region = req.nextUrl.searchParams.get('region') || 'AU';
	if (!REGION_PATTERN.test(region)) {
		return NextResponse.json({ error: 'Invalid region' }, { status: 400 });
	}
	if (!isShareId(shareId)) return sharedLinkNotFound();

	try {
		const shared = await querySharedWatchlist(shareId);
		if (!shared) return sharedLinkNotFound();

		const now = new Date();
		const films: SharedFilmProviders = {};
		for (const entry of shared.entries) {
			if (entry.providers && !isProvidersStale(entry, region, now)) {
				films[entry.filmId] = entry.providers.map(({ id, name, logoPath, kind }) => ({ id, name, logoPath, kind }));
			}
		}

		return NextResponse.json({ films }, { status: 200, headers: NO_STORE });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to load shared watchlist providers', error);
	}
};
