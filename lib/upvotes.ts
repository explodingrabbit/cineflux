import 'server-only';
import { BatchWriteCommand, DeleteCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, DdbClient, tableName } from '@/lib/dynamodb/client';

const TABLE_NAME = tableName('Upvotes');

// One row per upvote. ownerId (the watchlist owner's sub) is the partition
// key, so one query reads a whole list's upvotes; voterId-index finds one
// account's upvotes on every list, for deleting an account's data.
export type UpvoteItem = {
	ownerId: string;
	// `<filmId>#<voterId>`.
	filmVoter: string;
	filmId: number;
	voterId: string;
	// ISO timestamp.
	createdAt: string;
};

export type FilmUpvotes = { count: number; mine: boolean };

// Keyed by filmId. A film with no upvotes is absent.
export type UpvotesByFilm = Record<number, FilmUpvotes>;

const filmVoterKey = (filmId: number, voterId: string) => `${filmId}#${voterId}`;

const isConditionFailure = (error: unknown) => error instanceof Error && error.name === 'ConditionalCheckFailedException';

// Strongly consistent, so the counts returned straight after a toggle include it.
async function queryAll(
	keyCondition: string,
	values: Record<string, unknown>,
	client: DdbClient
): Promise<UpvoteItem[]> {
	const items: UpvoteItem[] = [];
	let startKey: Record<string, unknown> | undefined;
	do {
		const result = await client.send(new QueryCommand({
			TableName: TABLE_NAME,
			KeyConditionExpression: keyCondition,
			ExpressionAttributeValues: values,
			ConsistentRead: true,
			ExclusiveStartKey: startKey,
		}));
		items.push(...((result.Items ?? []) as UpvoteItem[]));
		startKey = result.LastEvaluatedKey;
	} while (startKey);
	return items;
}

export const queryUpvotes = (ownerId: string, client: DdbClient = ddb): Promise<UpvoteItem[]> =>
	queryAll('ownerId = :ownerId', { ':ownerId': ownerId }, client);

// The `#` keeps film 69 from matching film 694's rows.
export const queryFilmUpvotes = (ownerId: string, filmId: number, client: DdbClient = ddb): Promise<UpvoteItem[]> =>
	queryAll(
		'ownerId = :ownerId AND begins_with(filmVoter, :prefix)',
		{ ':ownerId': ownerId, ':prefix': `${filmId}#` },
		client
	);

// `mine` is only true for viewerId's own upvotes; without a viewer it's
// always false.
export function summariseUpvotes(rows: UpvoteItem[], viewerId?: string | null): UpvotesByFilm {
	const films: UpvotesByFilm = {};
	for (const row of rows) {
		const film = films[row.filmId] ?? { count: 0, mine: false };
		films[row.filmId] = {
			count: film.count + 1,
			mine: film.mine || (!!viewerId && row.voterId === viewerId),
		};
	}
	return films;
}

const summariseFilmUpvotes = (rows: UpvoteItem[], filmId: number, viewerId?: string | null): FilmUpvotes =>
	summariseUpvotes(rows, viewerId)[filmId] ?? { count: 0, mine: false };

// Conditional on there being no row yet, so upvoting twice keeps the first
// createdAt.
export async function putUpvote(ownerId: string, filmId: number, voterId: string, client: DdbClient = ddb): Promise<void> {
	const item: UpvoteItem = {
		ownerId,
		filmVoter: filmVoterKey(filmId, voterId),
		filmId,
		voterId,
		createdAt: new Date().toISOString(),
	};
	try {
		await client.send(new PutCommand({
			TableName: TABLE_NAME,
			Item: item,
			ConditionExpression: 'attribute_not_exists(filmVoter)',
		}));
	} catch (error) {
		if (!isConditionFailure(error)) throw error;
	}
}

export async function deleteUpvote(ownerId: string, filmId: number, voterId: string, client: DdbClient = ddb): Promise<void> {
	await client.send(new DeleteCommand({
		TableName: TABLE_NAME,
		Key: { ownerId, filmVoter: filmVoterKey(filmId, voterId) },
	}));
}

// Writes or deletes voterId's upvote, then reads the film's numbers back as
// voterId sees them.
export async function setUpvote(
	ownerId: string,
	filmId: number,
	voterId: string,
	upvoted: boolean,
	client: DdbClient = ddb
): Promise<FilmUpvotes> {
	if (upvoted) await putUpvote(ownerId, filmId, voterId, client);
	else await deleteUpvote(ownerId, filmId, voterId, client);
	return summariseFilmUpvotes(await queryFilmUpvotes(ownerId, filmId, client), filmId, voterId);
}

// A route's filmId segment as a TMDB ID, or null unless it's a positive integer.
export const parseFilmId = (param: string): number | null => {
	if (!/^[1-9][0-9]*$/.test(param)) return null;
	const filmId = Number(param);
	return Number.isSafeInteger(filmId) ? filmId : null;
};

const BATCH_SIZE = 25;
const MAX_BATCH_ATTEMPTS = 5;

type DeleteRequest = { DeleteRequest: { Key: Record<string, unknown> } };

async function deleteBatch(requests: DeleteRequest[], client: DdbClient): Promise<void> {
	let pending = requests;
	for (let attempt = 1; pending.length > 0; attempt++) {
		if (attempt > MAX_BATCH_ATTEMPTS) throw new Error(`${pending.length} upvotes left undeleted`);
		if (attempt > 1) await new Promise(resolve => setTimeout(resolve, 25 * 2 ** attempt));
		const result = await client.send(new BatchWriteCommand({ RequestItems: { [TABLE_NAME]: pending } }));
		pending = (result.UnprocessedItems?.[TABLE_NAME] ?? []) as DeleteRequest[];
	}
}

// Every upvote on the owner's list except the owner's own.
export async function deleteOthersUpvotes(ownerId: string, client: DdbClient = ddb): Promise<void> {
	const requests: DeleteRequest[] = (await queryUpvotes(ownerId, client))
		.filter(row => row.voterId !== ownerId)
		.map(row => ({ DeleteRequest: { Key: { ownerId, filmVoter: row.filmVoter } } }));
	for (let start = 0; start < requests.length; start += BATCH_SIZE) {
		await deleteBatch(requests.slice(start, start + BATCH_SIZE), client);
	}
}
