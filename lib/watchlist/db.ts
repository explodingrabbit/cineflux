import 'server-only';
import { isDeepStrictEqual } from 'node:util';
import { GetCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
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

// Optional timestamps that a write has to be able to clear, not just set —
// omitting one from an UpdateExpression would leave the old value in place.
// Not removedAt: merging only ever moves it later, so no write needs to
// clear it.
const CLEARABLE_FIELDS = ['watchedAt', 'lastAddedAt'] as const;
// Every field the merge reads to decide whether a film is on the list and
// whether it's watched — what a conditional write guards against changing
// underneath it.
const LIFECYCLE_FIELDS = ['addedAt', ...CLEARABLE_FIELDS, 'removedAt'] as const;

// Single-item read, distinct from queryWatchlistEntries (all of a user's
// rows) — used by the watchlist PUT route to check whether a film already
// has a tone score before deciding whether to call OpenAI again, and by
// writeResolvedWatchlistEntry to resolve a write against the current row.
// Strongly consistent, since a conditional write based on a stale read
// would just fail and retry.
export async function getWatchlistEntry(
	userId: string,
	filmId: WatchlistEntry['filmId'],
	client: DdbClient = ddb
): Promise<WatchlistEntry | null> {
	const result = await client.send(new GetCommand({
		TableName: TABLE_NAME,
		Key: { userId, filmId: String(filmId) },
		ConsistentRead: true,
	}));
	return result.Item ? fromItem(result.Item as WatchlistItem) : null;
}

export async function queryWatchlistEntries(userId: string, client: DdbClient = ddb): Promise<WatchlistEntry[]> {
	const result = await client.send(new QueryCommand({
		TableName: TABLE_NAME,
		KeyConditionExpression: 'userId = :userId',
		ExpressionAttributeValues: { ':userId': userId },
		// The sync route resolves its writes against these rows and skips any
		// that wouldn't change — a stale row would be returned as current
		// without a conditional write ever catching it.
		ConsistentRead: true,
	}));
	return ((result.Items ?? []) as WatchlistItem[]).map(fromItem);
}

// `expected` makes the write conditional on the row's lifecycle fields still
// matching it (null: on there being no row yet), failing with
// ConditionalCheckFailedException otherwise — see writeResolvedWatchlistEntry.
// Left undefined, the write is unconditional.
export async function putWatchlistEntry(
	userId: string,
	entry: WatchlistEntry,
	client: DdbClient = ddb,
	expected?: WatchlistEntry | null
): Promise<void> {
	const { userId: itemUserId, filmId, ...fields } = toItem(userId, entry);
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
	// The CLEARABLE_FIELDS each need an explicit REMOVE when absent (e.g.
	// watchedAt on un-watching).
	const names: Record<string, string> = {};
	const values: Record<string, unknown> = {};
	const setClauses: string[] = [];
	const removeClauses: string[] = [];
	for (const [key, value] of Object.entries(fields)) {
		if (value === undefined) continue;
		names[`#${key}`] = key;
		values[`:${key}`] = value;
		setClauses.push(`#${key} = :${key}`);
	}
	for (const key of CLEARABLE_FIELDS) {
		if (fields[key] !== undefined) continue;
		names[`#${key}`] = key;
		removeClauses.push(`#${key}`);
	}

	let condition: string | undefined;
	if (expected === null) {
		names['#filmId'] = 'filmId';
		condition = 'attribute_not_exists(#filmId)';
	} else if (expected) {
		condition = LIFECYCLE_FIELDS.map(key => {
			names[`#${key}`] = key;
			if (expected[key] === undefined) return `attribute_not_exists(#${key})`;
			values[`:expected_${key}`] = expected[key];
			return `#${key} = :expected_${key}`;
		}).join(' AND ');
	}

	await client.send(new UpdateCommand({
		TableName: TABLE_NAME,
		Key: { userId: itemUserId, filmId },
		UpdateExpression: removeClauses.length > 0
			? `SET ${setClauses.join(', ')} REMOVE ${removeClauses.join(', ')}`
			: `SET ${setClauses.join(', ')}`,
		...(condition ? { ConditionExpression: condition } : {}),
		ExpressionAttributeNames: names,
		ExpressionAttributeValues: values,
	}));
}

const MAX_WRITE_ATTEMPTS = 5;

// Read-resolve-write for one film's row, safe against concurrent writers:
// the write only lands if the row's lifecycle fields are still what
// `resolve` saw, and otherwise re-reads and resolves again. Without this, a
// device with a stale copy could overwrite a newer removal and bring the
// film back. `existing` skips the first read when the caller already has the
// row (e.g. from a Query); a stale one just costs a retry. Skips the write
// when the row wouldn't change. Returns what's stored afterwards.
export async function writeResolvedWatchlistEntry(
	userId: string,
	filmId: WatchlistEntry['filmId'],
	resolve: (existing: WatchlistEntry | null) => WatchlistEntry,
	{ client = ddb, existing }: { client?: DdbClient; existing?: WatchlistEntry | null } = {}
): Promise<WatchlistEntry> {
	let current = existing !== undefined ? existing : await getWatchlistEntry(userId, filmId, client);
	for (let attempt = 1; ; attempt++) {
		const next = resolve(current);
		if (current && isDeepStrictEqual(current, next)) return current;
		try {
			await putWatchlistEntry(userId, next, client, current);
			return next;
		} catch (error) {
			const conflict = error instanceof Error && error.name === 'ConditionalCheckFailedException';
			if (!conflict || attempt >= MAX_WRITE_ATTEMPTS) throw error;
			current = await getWatchlistEntry(userId, filmId, client);
		}
	}
}
