import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { parseFilmId, setUpvote } from '@/lib/upvotes';

const write = (upvoted: boolean) => async (req: NextRequest, { params }: RouteContext<'/api/upvotes/[filmId]'>) => {
	const sub = await getUserSub(req);
	if (!sub) return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });

	const filmId = parseFilmId((await params).filmId);
	if (filmId === null) return NextResponse.json({ status: 'error', error: 'Invalid filmId' }, { status: 400 });

	try {
		const { count, mine } = await setUpvote(sub, filmId, sub, upvoted);
		return NextResponse.json({ count, mine }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to save upvote', error, { status: 'error' });
	}
};

export const PUT = write(true);
export const DELETE = write(false);
