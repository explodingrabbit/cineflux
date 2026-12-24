import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getUserSub } from '@/lib/cognito/server';
import { cleanShareName } from '@/lib/watchlist/shareName';
import { deleteOthersUpvotes } from '@/lib/upvotes';
import { createShare, deleteShares, findShareForUser, renameShares } from '@/lib/watchlist/shares';

const unauthorized = () => NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
const invalidName = () => NextResponse.json({ status: 'error', error: 'Invalid name' }, { status: 400 });

// The `name` of a JSON body, undefined when there isn't one.
const readBodyName = async (req: NextRequest): Promise<unknown> => {
	try {
		const body: unknown = await req.json();
		return (body as { name?: unknown } | null)?.name;
	} catch {
		return undefined;
	}
};

// Never creates a link, so the Share button can look one up as soon as it
// shows without minting a link for every page view.
export const GET = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();

	try {
		const share = await findShareForUser(sub);
		return NextResponse.json({ shareId: share?.shareId ?? null, name: share?.name ?? null }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to look up share link', error, { status: 'error' });
	}
};

// An existing link keeps its name: renaming is PATCH's job.
export const POST = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();
	const name = cleanShareName((await readBodyName(req)) ?? '');
	if (name === null) return invalidName();

	try {
		const existing = await findShareForUser(sub);
		if (existing) return NextResponse.json(existing, { status: 200 });
		const shareId = await createShare(sub, name);
		return NextResponse.json({ shareId, name: name || null }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to create share link', error, { status: 'error' });
	}
};

export const PATCH = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();
	const name = cleanShareName(await readBodyName(req));
	if (name === null) return invalidName();

	try {
		const renamed = await renameShares(sub, name);
		if (renamed === 0) return NextResponse.json({ status: 'error', error: 'Not found' }, { status: 404 });
		return NextResponse.json({ name: name || null }, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to rename share link', error, { status: 'error' });
	}
};

export const DELETE = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) return unauthorized();

	try {
		await deleteShares(sub);
	} catch (error) {
		return serverErrorResponse(req, 'Failed to stop sharing', error, { status: 'error' });
	}

	// The link already no longer works, so a failure here still counts as
	// stopped; what's left is cleared by hand from the log.
	try {
		await deleteOthersUpvotes(sub);
	} catch (error) {
		console.error(`[api] DELETE /api/watchlist/share: failed to clear other accounts' upvotes for ${sub}`, error);
	}
	return new NextResponse(null, { status: 204 });
};
