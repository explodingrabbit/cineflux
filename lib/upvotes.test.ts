import { describe, expect, it, vi } from 'vitest';
import { BatchWriteCommand, DeleteCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
	deleteOthersUpvotes,
	deleteUpvote,
	putUpvote,
	queryFilmUpvotes,
	queryUpvotes,
	summariseUpvotes,
	type UpvoteItem,
} from './upvotes';

const fakeClient = () => ({ send: vi.fn() });

const row = (filmId: number, voterId: string, ownerId = 'owner'): UpvoteItem => ({
	ownerId,
	filmVoter: `${filmId}#${voterId}`,
	filmId,
	voterId,
	createdAt: '2026-01-01T00:00:00.000Z',
});

// The requests a batch write sends, as plain data.
const batchesSent = (client: ReturnType<typeof fakeClient>) => client.send.mock.calls
	.map(([command]) => command)
	.filter(command => command instanceof BatchWriteCommand)
	.map(command => command.input.RequestItems?.['cineflux-Upvotes'] as Array<{ DeleteRequest: { Key: { ownerId: string; filmVoter: string } } }>);

const clash = () => Object.assign(new Error('clash'), { name: 'ConditionalCheckFailedException' });

describe('upvotes', () => {
	it('reads every page of a list\'s upvotes', async () => {
		const client = fakeClient();
		client.send
			.mockResolvedValueOnce({ Items: [row(1, 'a')], LastEvaluatedKey: { k: 1 } })
			.mockResolvedValueOnce({ Items: [row(2, 'b')] });

		expect(await queryUpvotes('owner', client)).toEqual([row(1, 'a'), row(2, 'b')]);
		const [first, second] = client.send.mock.calls.map(([command]) => command);
		expect(first).toBeInstanceOf(QueryCommand);
		expect(first.input).toMatchObject({ TableName: 'cineflux-Upvotes', ExpressionAttributeValues: { ':ownerId': 'owner' } });
		expect(second.input.ExclusiveStartKey).toEqual({ k: 1 });
	});

	it('reads one film\'s upvotes by its key prefix, # included', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [] });

		await queryFilmUpvotes('owner', 69, client);

		expect(client.send.mock.calls[0][0].input).toMatchObject({
			KeyConditionExpression: 'ownerId = :ownerId AND begins_with(filmVoter, :prefix)',
			ExpressionAttributeValues: { ':ownerId': 'owner', ':prefix': '69#' },
		});
	});

	it('counts upvotes per film and marks only the viewer\'s own as mine', () => {
		const rows = [row(1, 'a'), row(1, 'b'), row(2, 'b'), row(3, 'c')];

		expect(summariseUpvotes(rows, 'b')).toEqual({
			1: { count: 2, mine: true },
			2: { count: 1, mine: true },
			3: { count: 1, mine: false },
		});
		expect(summariseUpvotes(rows)).toEqual({
			1: { count: 2, mine: false },
			2: { count: 1, mine: false },
			3: { count: 1, mine: false },
		});
	});

	it('writes an upvote only where there isn\'t one already', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putUpvote('owner', 694, 'voter', client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		expect(command.input).toMatchObject({
			Item: { ownerId: 'owner', filmVoter: '694#voter', filmId: 694, voterId: 'voter', createdAt: expect.any(String) },
			ConditionExpression: 'attribute_not_exists(filmVoter)',
		});
	});

	it('keeps the first upvote when upvoting twice', async () => {
		const client = fakeClient();
		client.send.mockResolvedValueOnce({}).mockRejectedValueOnce(clash());

		await putUpvote('owner', 694, 'voter', client);
		await expect(putUpvote('owner', 694, 'voter', client)).resolves.toBeUndefined();
	});

	it('passes on other write errors', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(putUpvote('owner', 694, 'voter', client)).rejects.toThrow('dynamo down');
	});

	it('deletes one upvote by its key', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await deleteUpvote('owner', 694, 'voter', client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(DeleteCommand);
		expect(command.input.Key).toEqual({ ownerId: 'owner', filmVoter: '694#voter' });
		expect(command.input).not.toHaveProperty('ConditionExpression');
	});

	it('deletes every other account\'s upvotes, keeping the owner\'s, in batches of 25', async () => {
		const others = Array.from({ length: 30 }, (_, index) => row(index + 1, `voter-${index}`));
		const client = fakeClient();
		client.send.mockImplementation(async (command: unknown) => {
			if (command instanceof QueryCommand) return { Items: [row(1, 'owner'), ...others, row(2, 'owner')] };
			return {};
		});

		await deleteOthersUpvotes('owner', client);

		const keys = batchesSent(client).map(batch => batch.map(request => request.DeleteRequest.Key.filmVoter));
		expect(keys.map(batch => batch.length)).toEqual([25, 5]);
		expect(keys.flat()).toEqual(others.map(other => other.filmVoter));
	});

	it('retries the items a batch left unprocessed', async () => {
		const client = fakeClient();
		let batchCalls = 0;
		client.send.mockImplementation(async (command: unknown) => {
			if (command instanceof QueryCommand) return { Items: [row(1, 'a'), row(2, 'b')] };
			batchCalls++;
			if (batchCalls === 1) {
				return { UnprocessedItems: { 'cineflux-Upvotes': [{ DeleteRequest: { Key: { ownerId: 'owner', filmVoter: '2#b' } } }] } };
			}
			return {};
		});

		await deleteOthersUpvotes('owner', client);

		const batches = batchesSent(client);
		expect(batches).toHaveLength(2);
		expect(batches[1]).toEqual([{ DeleteRequest: { Key: { ownerId: 'owner', filmVoter: '2#b' } } }]);
	});

	it('writes nothing when only the owner has upvoted', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [row(1, 'owner')] });

		await deleteOthersUpvotes('owner', client);

		expect(client.send).toHaveBeenCalledTimes(1);
	});
});
