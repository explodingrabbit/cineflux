import { NextResponse, type NextRequest } from 'next/server';
import { QueryCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, tableName } from '@/lib/dynamodb/client';
import { getUserSub } from '@/lib/cognito/server';
import type { WatchlistEntry } from '@/lib/watchlist';

const TABLE_NAME = tableName('Watchlists');

// One row per (userId, filmId) — userId is the partition key, filmId the
// sort key, and (confirmed against the actual table) filmId is stored as a
// String, unlike the app's own WatchlistEntry.filmId which is a number.
type WatchlistItem = {
	userId: string;
	filmId: string;
	title: string;
	year: number | null;
	posterPath: string | null;
	addedAt: string;
};

const toItem = (userId: string, entry: WatchlistEntry): WatchlistItem => ({
	userId,
	filmId: String(entry.filmId),
	title: entry.title,
	year: entry.year,
	posterPath: entry.posterPath,
	addedAt: entry.addedAt,
});

const fromItem = (item: WatchlistItem): WatchlistEntry => ({
	filmId: Number(item.filmId),
	title: item.title,
	year: item.year,
	posterPath: item.posterPath,
	addedAt: item.addedAt,
});

const isValidEntry = (entry: unknown): entry is WatchlistEntry => {
	if (!entry || typeof entry !== 'object') return false;
	const e = entry as Record<string, unknown>;
	return typeof e.filmId === 'number' && typeof e.addedAt === 'string';
};

// Union by filmId; when a film appears on both sides, the earlier addedAt
// wins outright (whole entry, not just the timestamp) — same person's own
// actions across devices, so the earlier one reflects when they first
// decided to track it. Deterministic and idempotent: re-running with the
// same local list against the just-written DB state produces the same
// merged result, safe to retry after a flaky response.
const mergeEntries = (remote: WatchlistEntry[], local: WatchlistEntry[]): WatchlistEntry[] => {
	const byFilmId = new Map<number, WatchlistEntry>();
	for (const entry of [...remote, ...local]) {
		const existing = byFilmId.get(entry.filmId);
		if (!existing || entry.addedAt < existing.addedAt) {
			byFilmId.set(entry.filmId, entry);
		}
	}
	return Array.from(byFilmId.values()).sort((a, b) => a.addedAt.localeCompare(b.addedAt));
};

export const POST = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	try {
		const body = await req.json();
		const localEntries: WatchlistEntry[] = Array.isArray(body?.entries)
			? body.entries.filter(isValidEntry)
			: [];

		const existing = await ddb.send(new QueryCommand({
			TableName: TABLE_NAME,
			KeyConditionExpression: 'userId = :userId',
			ExpressionAttributeValues: { ':userId': sub },
		}));
		const remoteEntries = ((existing.Items ?? []) as WatchlistItem[]).map(fromItem);

		const merged = mergeEntries(remoteEntries, localEntries);

		// No BatchWriteItem permission on this table — individual PutItem
		// calls instead. Merge is add-only (never deletes rows), so this only
		// ever needs to (re-)write the merged set, not reconcile removals.
		await Promise.all(
			merged.map(entry => ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: toItem(sub, entry) })))
		);

		return NextResponse.json({ status: 'ok', entries: merged }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
