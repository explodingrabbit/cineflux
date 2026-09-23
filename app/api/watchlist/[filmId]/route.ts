import { NextResponse, type NextRequest } from 'next/server';
import { getUserSub } from '@/lib/cognito/server';
import { putWatchlistEntry, deleteWatchlistEntry } from '@/lib/watchlist/db';

export const PUT = async (req: NextRequest, { params }: RouteContext<'/api/watchlist/[filmId]'>) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	const { filmId: filmIdParam } = await params;
	const filmId = Number(filmIdParam);
	if (!Number.isFinite(filmId)) {
		return NextResponse.json({ status: 'error', error: 'Invalid filmId' }, { status: 400 });
	}

	try {
		const body = await req.json();
		if (typeof body?.title !== 'string' || typeof body?.addedAt !== 'string') {
			return NextResponse.json({ status: 'error', error: 'Missing title or addedAt' }, { status: 400 });
		}

		await putWatchlistEntry(sub, {
			filmId,
			title: body.title,
			year: typeof body.year === 'number' ? body.year : null,
			posterPath: typeof body.posterPath === 'string' ? body.posterPath : null,
			addedAt: body.addedAt,
			// This PUT fully overwrites the item, so omitting watchedAt here
			// (e.g. when un-watching) correctly clears it, same as any other
			// field.
			...(typeof body.watchedAt === 'string' ? { watchedAt: body.watchedAt } : {}),
		});

		return NextResponse.json({ status: 'ok' }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};

export const DELETE = async (req: NextRequest, { params }: RouteContext<'/api/watchlist/[filmId]'>) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	const { filmId: filmIdParam } = await params;
	const filmId = Number(filmIdParam);
	if (!Number.isFinite(filmId)) {
		return NextResponse.json({ status: 'error', error: 'Invalid filmId' }, { status: 400 });
	}

	try {
		await deleteWatchlistEntry(sub, filmId);

		return NextResponse.json({ status: 'ok' }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
