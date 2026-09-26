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

		// Only filmId/title/year/posterPath/addedAt/watchedAt are validated and
		// normalized here — anything else on the body (e.g. a mood score a
		// newer client attaches) rides through via `...rest` instead of being
		// silently dropped. putWatchlistEntry only ever SETs/REMOVEs the fields
		// present on this entry, so omitting watchedAt here (e.g. when
		// un-watching) still correctly clears it, without touching any other
		// attribute already on the row.
		const { filmId: _filmId, title, year, posterPath, addedAt, watchedAt, ...rest } = body;

		await putWatchlistEntry(sub, {
			...rest,
			filmId,
			title,
			year: typeof year === 'number' ? year : null,
			posterPath: typeof posterPath === 'string' ? posterPath : null,
			addedAt,
			...(typeof watchedAt === 'string' ? { watchedAt } : {}),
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
