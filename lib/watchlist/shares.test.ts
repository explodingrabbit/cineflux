import { describe, expect, it, vi } from 'vitest';
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { createShare, deleteShares, findShareForUser, getShareUserId, renameShares } from './shares';
import { isShareId } from './shareId';

const fakeClient = () => ({ send: vi.fn() });

const id = (letter: string) => letter.repeat(22);

const share = (letter: string, day: string, extra: Record<string, unknown> = {}) => ({
	shareId: id(letter),
	userId: 'user-1',
	createdAt: `${day}T00:00:00.000Z`,
	...extra,
});

// A client whose index lists `indexed` and whose table holds the same rows,
// less any in `deleted`. Updates and deletes succeed unless `failing` names
// their row.
const tableClient = (indexed: ReturnType<typeof share>[], { deleted = [] as string[], failing = [] as string[] } = {}) => {
	const client = fakeClient();
	client.send.mockImplementation(async (command: unknown) => {
		if (command instanceof QueryCommand) return { Items: indexed };
		const key = (command as GetCommand).input.Key as { shareId: string };
		if (command instanceof GetCommand) {
			if (deleted.includes(key.shareId)) return {};
			return { Item: indexed.find(item => item.shareId === key.shareId) };
		}
		if (deleted.includes(key.shareId)) throw clash();
		if (failing.includes(key.shareId)) throw new Error('dynamo down');
		return {};
	});
	return client;
};

const writes = (client: ReturnType<typeof fakeClient>, type: typeof UpdateCommand | typeof DeleteCommand) =>
	client.send.mock.calls.map(([command]) => command).filter(command => command instanceof type);

const clash = () => Object.assign(new Error('clash'), { name: 'ConditionalCheckFailedException' });

describe('watchlist/shares', () => {
	it('finds a user\'s link through the userId index, with its name from the table', async () => {
		const client = tableClient([share('a', '2026-01-01', { name: 'Sam’s watchlist' })]);

		expect(await findShareForUser('user-1', client)).toEqual({ shareId: id('a'), name: 'Sam’s watchlist' });
		const query = client.send.mock.calls[0][0];
		expect(query).toBeInstanceOf(QueryCommand);
		expect(query.input).toMatchObject({ IndexName: 'userId-index', ExpressionAttributeValues: { ':userId': 'user-1' } });
		expect(client.send.mock.calls[1][0]).toBeInstanceOf(GetCommand);
	});

	it('gives a null name for a link without one', async () => {
		const client = tableClient([share('a', '2026-01-01')]);

		expect(await findShareForUser('user-1', client)).toEqual({ shareId: id('a'), name: null });
	});

	it('returns null when the user has never shared', async () => {
		expect(await findShareForUser('user-1', tableClient([]))).toBeNull();
	});

	it('returns the oldest of two links', async () => {
		const client = tableClient([share('b', '2026-01-02'), share('a', '2026-01-01')]);

		expect((await findShareForUser('user-1', client))?.shareId).toBe(id('a'));
	});

	it('skips a link the index still lists but the table no longer has', async () => {
		const client = tableClient([share('a', '2026-01-01')], { deleted: [id('a')] });

		expect(await findShareForUser('user-1', client)).toBeNull();
	});

	it('reads every page of the index', async () => {
		const client = fakeClient();
		client.send.mockImplementation(async (command: unknown) => {
			if (command instanceof GetCommand) return { Item: share('a', '2026-01-01') };
			const isFirstPage = !(command as QueryCommand).input.ExclusiveStartKey;
			if (isFirstPage) return { Items: [share('b', '2026-01-02')], LastEvaluatedKey: { k: 1 } };
			return { Items: [share('a', '2026-01-01')] };
		});

		expect((await findShareForUser('user-1', client))?.shareId).toBe(id('a'));
		expect(client.send.mock.calls.filter(([command]) => command instanceof QueryCommand)).toHaveLength(2);
	});

	it('creates a link with a well-formed ID, only where that ID is unused', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		const shareId = await createShare('user-1', 'Sam’s watchlist', client);

		expect(isShareId(shareId)).toBe(true);
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		expect(command.input).toMatchObject({
			Item: { shareId, userId: 'user-1', createdAt: expect.any(String), name: 'Sam’s watchlist' },
			ConditionExpression: 'attribute_not_exists(shareId)',
		});
	});

	it('stores no name attribute for an empty name', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await createShare('user-1', '', client);

		expect(client.send.mock.calls[0][0].input.Item).not.toHaveProperty('name');
	});

	it('retries with a new ID when the ID is already taken', async () => {
		const client = fakeClient();
		client.send.mockRejectedValueOnce(clash()).mockResolvedValueOnce({});

		const shareId = await createShare('user-1', '', client);

		expect(client.send).toHaveBeenCalledTimes(2);
		const firstId = client.send.mock.calls[0][0].input.Item.shareId;
		expect(shareId).toBe(client.send.mock.calls[1][0].input.Item.shareId);
		expect(shareId).not.toBe(firstId);
	});

	it('gives up on other errors', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(createShare('user-1', '', client)).rejects.toThrow('dynamo down');
		expect(client.send).toHaveBeenCalledTimes(1);
	});

	it('looks up whose list a link opens', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Item: { shareId: 'a'.repeat(22), userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' } });

		expect(await getShareUserId('a'.repeat(22), client)).toBe('user-1');
		expect(client.send.mock.calls[0][0]).toBeInstanceOf(GetCommand);
	});

	it('returns null for an unknown link', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		expect(await getShareUserId('a'.repeat(22), client)).toBeNull();
	});
	it('renames every link the user has, duplicates included, only where it\'s still theirs', async () => {
		const client = tableClient([share('a', '2026-01-01'), share('b', '2026-01-02')]);

		expect(await renameShares('user-1', 'Film night', client)).toBe(2);
		const updates = writes(client, UpdateCommand);
		expect(updates.map(command => command.input.Key)).toEqual([{ shareId: id('a') }, { shareId: id('b') }]);
		expect(updates[0].input).toMatchObject({
			UpdateExpression: 'SET #name = :name',
			ConditionExpression: 'userId = :userId',
			ExpressionAttributeValues: { ':userId': 'user-1', ':name': 'Film night' },
		});
	});

	it('removes the name attribute for an empty name', async () => {
		const client = tableClient([share('a', '2026-01-01', { name: 'Old' })]);

		await renameShares('user-1', '', client);

		expect(writes(client, UpdateCommand)[0].input).toMatchObject({
			UpdateExpression: 'REMOVE #name',
			ExpressionAttributeValues: { ':userId': 'user-1' },
		});
	});

	it('renames nothing when the user has no link', async () => {
		const client = tableClient([]);

		expect(await renameShares('user-1', 'x', client)).toBe(0);
		expect(writes(client, UpdateCommand)).toHaveLength(0);
	});

	it('doesn\'t count a link that failed the ownership condition', async () => {
		const client = tableClient([share('a', '2026-01-01')], { deleted: [id('a')] });

		expect(await renameShares('user-1', 'x', client)).toBe(0);
	});

	it('deletes every link the user has, duplicates included, only where it\'s still theirs', async () => {
		const client = tableClient([share('a', '2026-01-01'), share('b', '2026-01-02')]);

		await deleteShares('user-1', client);

		const deletes = writes(client, DeleteCommand);
		expect(deletes.map(command => command.input.Key)).toEqual([{ shareId: id('a') }, { shareId: id('b') }]);
		expect(deletes[0].input).toMatchObject({ ConditionExpression: 'userId = :userId', ExpressionAttributeValues: { ':userId': 'user-1' } });
	});

	it('has nothing to delete when the user has no link', async () => {
		const client = tableClient([]);

		await expect(deleteShares('user-1', client)).resolves.toBeUndefined();
		expect(writes(client, DeleteCommand)).toHaveLength(0);
	});

	it('treats a link already gone as deleted', async () => {
		const client = tableClient([share('a', '2026-01-01')], { deleted: [id('a')] });

		await expect(deleteShares('user-1', client)).resolves.toBeUndefined();
	});

	it('attempts every delete, then fails if any did', async () => {
		const client = tableClient([share('a', '2026-01-01'), share('b', '2026-01-02')], { failing: [id('a')] });

		await expect(deleteShares('user-1', client)).rejects.toThrow('dynamo down');
		expect(writes(client, DeleteCommand)).toHaveLength(2);
	});
});
