import { NextResponse, type NextRequest } from 'next/server';
import { PutCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, tableName } from '@/lib/dynamodb/client';
import { getUserSub } from '@/lib/cognito/server';

const TABLE_NAME = tableName('Watchlists');

// filmId is stored as a String sort key in DynamoDB despite being a number
// app-side — confirmed against the actual table (see the sync route).
type WatchlistItem = {
	userId: string;
	filmId: string;
	title: string;
	year: number | null;
	posterPath: string | null;
	addedAt: string;
};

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

		const item: WatchlistItem = {
			userId: sub,
			filmId: String(filmId),
			title: body.title,
			year: typeof body.year === 'number' ? body.year : null,
			posterPath: typeof body.posterPath === 'string' ? body.posterPath : null,
			addedAt: body.addedAt,
		};

		await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));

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
		await ddb.send(new DeleteCommand({
			TableName: TABLE_NAME,
			Key: { userId: sub, filmId: String(filmId) },
		}));

		return NextResponse.json({ status: 'ok' }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
