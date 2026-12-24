import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { queryUpvotes, summariseUpvotes } from '@/lib/upvotes';

// Every upvote on the caller's own list: theirs and those of anyone they've
// shared it with, as counts.
export const GET = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });

	try {
		const films = summariseUpvotes(await queryUpvotes(sub), sub);
		return NextResponse.json({ films }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to load upvotes', error, { status: 'error' });
	}
};
