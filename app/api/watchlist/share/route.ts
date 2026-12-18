import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { createShare, findShareIdForUser } from '@/lib/watchlist/shares';

const unauthorized = () => NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });

// Never creates a link, so the Share button can look one up as soon as it
// shows without minting a link for every page view.
export const GET = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();

	try {
		const shareId = await findShareIdForUser(sub);
		return NextResponse.json({ shareId }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to look up share link', error, { status: 'error' });
	}
};

export const POST = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();

	try {
		const shareId = (await findShareIdForUser(sub)) ?? (await createShare(sub));
		return NextResponse.json({ shareId }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to create share link', error, { status: 'error' });
	}
};
