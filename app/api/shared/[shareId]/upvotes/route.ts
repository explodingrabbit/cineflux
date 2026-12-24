import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { queryUpvotes, summariseUpvotes } from '@/lib/upvotes';
import { isShareId } from '@/lib/watchlist/shareId';
import { getShare } from '@/lib/watchlist/shares';
import { NO_STORE, sharedLinkNotFound } from '../responses';

// Counts for everyone with the link, signed in or not. mine is the caller's
// own upvotes, so it's always false when signed out.
export const GET = async (req: NextRequest, { params }: RouteContext<'/api/shared/[shareId]/upvotes'>) => {
	const { shareId } = await params;
	if (!isShareId(shareId)) return sharedLinkNotFound();

	try {
		const [share, sub] = await Promise.all([getShare(shareId), getUserSub(req)]);
		if (!share) return sharedLinkNotFound();

		const films = summariseUpvotes(await queryUpvotes(share.userId), sub);
		return NextResponse.json({ films }, { status: 200, headers: NO_STORE });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to load upvotes', error);
	}
};
