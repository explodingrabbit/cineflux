import 'server-only';
import { GetCommand, QueryCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, DdbClient, tableName } from '@/lib/dynamodb/client';
import type { WatchlistEntry } from '@/lib/watchlist';

const TABLE_NAME = tableName('Watchlists');

// One row per (userId, filmId) — userId is the partition key, filmId the
// sort key, and (confirmed against the actual table) filmId is stored as a
// String, unlike the app's own WatchlistEntry.filmId which is a number.
export type WatchlistItem = {
	userId: string;
	filmId: string;
	title: string;
	year: number | null;
	posterPath: string | null;
	addedAt: string;
	watchedAt?: string;
	// See the matching note on WatchlistEntry — round-trips whatever
	// attributes are actually present (tone and genres included) rather than
	// only a fixed set of known ones.
	[key: string]: unknown;
};

export const toItem = (userId: string, entry: WatchlistEntry): WatchlistItem => {
	const { filmId, watchedAt, ...rest } = entry;
	return {
		...rest,
		userId,
		filmId: String(filmId),
		...(watchedAt ? { watchedAt } : {}),
	};
};

export const fromItem = (item: WatchlistItem): WatchlistEntry => {
	const { userId, filmId, watchedAt, ...rest } = item;
	return {
		...rest,
		filmId: Number(filmId),
		...(watchedAt ? { watchedAt } : {}),
	};
};

// Single-item read, distinct from queryWatchlistEntries (all of a user's
// rows) — used by the watchlist PUT route to check whether a film already
// has a tone score before deciding whether to call OpenAI again.
export async function getWatchlistEntry(
	userId: string,
	filmId: WatchlistEntry['filmId'],
	client: DdbClient = ddb
): Promise<WatchlistEntry | null> {
	const result = await client.send(new GetCommand({
		TableName: TABLE_NAME,
		Key: { userId, filmId: String(filmId) },
	}));
	return result.Item ? fromItem(result.Item as WatchlistItem) : null;
}

export async function queryWatchlistEntries(userId: string, client: DdbClient = ddb): Promise<WatchlistEntry[]> {
	const result = await client.send(new QueryCommand({
		TableName: TABLE_NAME,
		KeyConditionExpression: 'userId = :userId',
		ExpressionAttributeValues: { ':userId': userId },
	}));
	return ((result.Items ?? []) as WatchlistItem[]).map(fromItem);
}

export async function putWatchlistEntry(userId: string, entry: WatchlistEntry, client: DdbClient = ddb): Promise<void> {
	const { userId: itemUserId, filmId, watchedAt, ...rest } = toItem(userId, entry);
	// UpdateItem, not PutItem — this only ever touches the attributes named
	// below, so one already on the row that this version of the app doesn't
	// model (added by a newer client, a one-off migration, etc.) survives
	// instead of being wiped by a full-item replace. The SET clause is built
	// from whatever's actually on `rest` — title/year/posterPath/addedAt plus
	// anything else the entry carries (e.g. a mood score) — rather than a
	// fixed field list, so an unmodeled attribute on the entry itself also
	// gets written instead of silently dropped. Every name is aliased, not
	// just the reserved ones (year), since a future unmodeled attribute could
	// collide with a reserved word we don't know to guard against today.
	// watchedAt still needs an explicit REMOVE to clear it on un-watching,
	// since omitting it from an UpdateExpression just leaves the existing
	// value alone.
	const names: Record<string, string> = { '#watchedAt': 'watchedAt' };
	const values: Record<string, unknown> = {};
	const setClauses: string[] = [];
	for (const [key, value] of Object.entries(rest)) {
		names[`#${key}`] = key;
		values[`:${key}`] = value;
		setClauses.push(`#${key} = :${key}`);
	}
	if (watchedAt !== undefined) {
		values[':watchedAt'] = watchedAt;
		setClauses.push('#watchedAt = :watchedAt');
	}

	await client.send(new UpdateCommand({
		TableName: TABLE_NAME,
		Key: { userId: itemUserId, filmId },
		UpdateExpression: watchedAt !== undefined
			? `SET ${setClauses.join(', ')}`
			: `SET ${setClauses.join(', ')} REMOVE #watchedAt`,
		ExpressionAttributeNames: names,
		ExpressionAttributeValues: values,
	}));
}

export async function deleteWatchlistEntry(
	userId: string,
	filmId: WatchlistEntry['filmId'],
	client: DdbClient = ddb
): Promise<void> {
	await client.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { userId, filmId: String(filmId) } }));
}
