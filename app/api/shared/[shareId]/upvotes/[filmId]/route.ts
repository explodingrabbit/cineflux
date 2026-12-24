import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { parseFilmId, setUpvote } from '@/lib/upvotes';
import { getWatchlistEntry } from '@/lib/watchlist/db';
import { isLive } from '@/lib/watchlist/merge';
import { isShareId } from '@/lib/watchlist/shareId';
import { getShare } from '@/lib/watchlist/shares';
import { NO_STORE, sharedLinkNotFound } from '../../responses';

// The caller's upvote, counted on the list's owner's list.
const write = (upvoted: boolean) => async (req: NextRequest, { params }: RouteContext<'/api/shared/[shareId]/upvotes/[filmId]'>) => {
	const { shareId, filmId: filmIdParam } = await params;
	if (!isShareId(shareId)) return sharedLinkNotFound();
	const filmId = parseFilmId(filmIdParam);
	if (filmId === null) return NextResponse.json({ error: 'Invalid filmId' }, { status: 400, headers: NO_STORE });

	const sub = await getUserSub(req);
	if (!sub) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });

	try {
		const share = await getShare(shareId);
		if (!share) return sharedLinkNotFound();

		// Only a film the link shows can gain upvotes. Taking one away isn't
		// checked, so an upvote on a film since watched or removed can still be
		// undone.
		if (upvoted) {
			const entry = await getWatchlistEntry(share.userId, filmId);
			if (!entry || !isLive(entry) || entry.watchedAt) return sharedLinkNotFound();
		}

		const { count, mine } = await setUpvote(share.userId, filmId, sub, upvoted);
		return NextResponse.json({ count, mine }, { status: 200, headers: NO_STORE });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to save upvote', error);
	}
};

export const PUT = write(true);
export const DELETE = write(false);
