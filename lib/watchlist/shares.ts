import 'server-only';
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, DdbClient, tableName } from '@/lib/dynamodb/client';
import type { WatchlistEntry } from '@/lib/watchlist';
import { queryWatchlistEntries } from './db';
import { isLive } from './merge';
import { generateShareId } from './shareId';

const TABLE_NAME = tableName('WatchlistShares');
const USER_INDEX = 'userId-index';

// One row per share link. shareId is the partition key; userId-index finds a
// user's links.
type ShareItem = {
	shareId: string;
	userId: string;
	// ISO timestamp.
	createdAt: string;
	// Absent means no name.
	name?: string;
};

export type UserShare = { shareId: string; name: string | null };

const isOlder = (a: ShareItem, b: ShareItem) =>
	a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.shareId < b.shareId);

const isConditionFailure = (error: unknown) => error instanceof Error && error.name === 'ConditionalCheckFailedException';

// Oldest first.
async function queryUserShares(userId: string, client: DdbClient): Promise<ShareItem[]> {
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
	return items.sort((a, b) => (isOlder(a, b) ? -1 : 1));
}

// The index updates shortly after the table, so two first shares at once can
// leave a user with two links. Both open the same list, so instead of locking
// against that, the oldest is always the one returned. For the same reason
// the index can still list a link that was just stopped, so each is read back
// from the table before it's returned.
export async function findShareForUser(userId: string, client: DdbClient = ddb): Promise<UserShare | null> {
	for (const indexed of await queryUserShares(userId, client)) {
		const share = await getShare(indexed.shareId, client);
		if (share?.userId === userId) return { shareId: share.shareId, name: share.name ?? null };
	}
	return null;
}

const MAX_CREATE_ATTEMPTS = 3;

// The write is conditional on the ID being unused, so the practically
// impossible clash with an existing link gets a fresh ID rather than handing
// someone else's list to this user. An empty name is stored as no attribute.
export async function createShare(userId: string, name: string, client: DdbClient = ddb): Promise<string> {
	for (let attempt = 1; ; attempt++) {
		const item: ShareItem = {
			shareId: generateShareId(),
			userId,
			createdAt: new Date().toISOString(),
			...(name ? { name } : {}),
		};
		try {
			await client.send(new PutCommand({
				TableName: TABLE_NAME,
				Item: item,
				ConditionExpression: 'attribute_not_exists(shareId)',
			}));
			return item.shareId;
		} catch (error) {
			if (!isConditionFailure(error) || attempt >= MAX_CREATE_ATTEMPTS) throw error;
		}
	}
}

// Renames every link the user has, duplicates included, so whichever is
// oldest shows the new name. Each write is conditional on the row still being
// this user's, so a link stopped meanwhile isn't recreated. Returns how many
// were renamed.
export async function renameShares(userId: string, name: string, client: DdbClient = ddb): Promise<number> {
	let renamed = 0;
	for (const { shareId } of await queryUserShares(userId, client)) {
		try {
			await client.send(new UpdateCommand({
				TableName: TABLE_NAME,
				Key: { shareId },
				UpdateExpression: name ? 'SET #name = :name' : 'REMOVE #name',
				ConditionExpression: 'userId = :userId',
				ExpressionAttributeNames: { '#name': 'name' },
				ExpressionAttributeValues: name ? { ':userId': userId, ':name': name } : { ':userId': userId },
			}));
			renamed++;
		} catch (error) {
			if (!isConditionFailure(error)) throw error;
		}
	}
	return renamed;
}

// Deletes every link the user has. Every delete is attempted even if one
// fails, so trying again only has what's left to do.
export async function deleteShares(userId: string, client: DdbClient = ddb): Promise<void> {
	const shares = await queryUserShares(userId, client);
	const results = await Promise.allSettled(shares.map(({ shareId }) => client.send(new DeleteCommand({
		TableName: TABLE_NAME,
		Key: { shareId },
		ConditionExpression: 'userId = :userId',
		ExpressionAttributeValues: { ':userId': userId },
	}))));
	const failure = results.find(result => result.status === 'rejected' && !isConditionFailure(result.reason));
	if (failure) throw (failure as PromiseRejectedResult).reason;
}

async function getShare(shareId: string, client: DdbClient): Promise<ShareItem | null> {
	const result = await client.send(new GetCommand({ TableName: TABLE_NAME, Key: { shareId } }));
	return (result.Item as ShareItem | undefined) ?? null;
}

export async function getShareUserId(shareId: string, client: DdbClient = ddb): Promise<string | null> {
	const share = await getShare(shareId, client);
	return share?.userId ?? null;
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
