import 'server-only';
import { GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, DdbClient, tableName } from '@/lib/dynamodb/client';
import type { WatchlistEntry } from '@/lib/watchlist';
import { queryWatchlistEntries } from './db';
import { isLive } from './merge';
import { generateShareId } from './shareId';

const TABLE_NAME = tableName('WatchlistShares');
const USER_INDEX = 'userId-index';

// One row per share link. shareId is the partition key; userId-index finds a
// user's existing link.
type ShareItem = {
	shareId: string;
	userId: string;
	// ISO timestamp.
	createdAt: string;
};

// The index updates shortly after the table, so two first shares at once can
// leave a user with two links. Both open the same list, so instead of locking
// against that, the oldest is always the one returned.
export async function findShareIdForUser(userId: string, client: DdbClient = ddb): Promise<string | null> {
	const items: ShareItem[] = [];
	let startKey: Record<string, unknown> | undefined;
	do {
		const result = await client.send(new QueryCommand({
			TableName: TABLE_NAME,
			IndexName: USER_INDEX,
			KeyConditionExpression: 'userId = :userId',
			ExpressionAttributeValues: { ':userId': userId },
			ExclusiveStartKey: startKey,
		}));
		items.push(...((result.Items ?? []) as ShareItem[]));
		startKey = result.LastEvaluatedKey;
	} while (startKey);

	let oldest: ShareItem | undefined;
	for (const item of items) {
		if (!oldest || item.createdAt < oldest.createdAt || (item.createdAt === oldest.createdAt && item.shareId < oldest.shareId)) {
			oldest = item;
		}
	}
	return oldest?.shareId ?? null;
}

const MAX_CREATE_ATTEMPTS = 3;

// The write is conditional on the ID being unused, so the practically
// impossible clash with an existing link gets a fresh ID rather than handing
// someone else's list to this user.
export async function createShare(userId: string, client: DdbClient = ddb): Promise<string> {
	for (let attempt = 1; ; attempt++) {
		const item: ShareItem = { shareId: generateShareId(), userId, createdAt: new Date().toISOString() };
		try {
			await client.send(new PutCommand({
				TableName: TABLE_NAME,
				Item: item,
				ConditionExpression: 'attribute_not_exists(shareId)',
			}));
			return item.shareId;
		} catch (error) {
			const clash = error instanceof Error && error.name === 'ConditionalCheckFailedException';
			if (!clash || attempt >= MAX_CREATE_ATTEMPTS) throw error;
		}
	}
}

export async function getShareUserId(shareId: string, client: DdbClient = ddb): Promise<string | null> {
	const result = await client.send(new GetCommand({ TableName: TABLE_NAME, Key: { shareId } }));
	const item = result.Item as ShareItem | undefined;
	return item?.userId ?? null;
}

// The sharer's live, unwatched films, newest added first (by addedAt, as the
// "Recently added" sort), or null for an unknown link. Full entries: callers
// pick what leaves the server.
export async function querySharedEntries(shareId: string, client: DdbClient = ddb): Promise<WatchlistEntry[] | null> {
	const userId = await getShareUserId(shareId, client);
	if (!userId) return null;
	const entries = await queryWatchlistEntries(userId, client);
	return entries
		.filter(entry => isLive(entry) && !entry.watchedAt)
		.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}
