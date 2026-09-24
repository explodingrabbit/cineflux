import 'server-only';
import { GetCommand, QueryCommand, PutCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, DdbClient, tableName } from '@/lib/dynamodb/client';
import type { WatchlistEntry, FilmTone } from '@/lib/watchlist';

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
	tone?: FilmTone;
};

export const toItem = (userId: string, entry: WatchlistEntry): WatchlistItem => ({
	userId,
	filmId: String(entry.filmId),
	title: entry.title,
	year: entry.year,
	posterPath: entry.posterPath,
	addedAt: entry.addedAt,
	...(entry.watchedAt ? { watchedAt: entry.watchedAt } : {}),
	...(entry.tone ? { tone: entry.tone } : {}),
});

export const fromItem = (item: WatchlistItem): WatchlistEntry => ({
	filmId: Number(item.filmId),
	title: item.title,
	year: item.year,
	posterPath: item.posterPath,
	addedAt: item.addedAt,
	...(item.watchedAt ? { watchedAt: item.watchedAt } : {}),
	...(item.tone ? { tone: item.tone } : {}),
});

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
	await client.send(new PutCommand({ TableName: TABLE_NAME, Item: toItem(userId, entry) }));
}

export async function deleteWatchlistEntry(
	userId: string,
	filmId: WatchlistEntry['filmId'],
	client: DdbClient = ddb
): Promise<void> {
	await client.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { userId, filmId: String(filmId) } }));
}
