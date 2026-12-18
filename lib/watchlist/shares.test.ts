import { describe, expect, it, vi } from 'vitest';
import { GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { createShare, findShareIdForUser, getShareUserId } from './shares';
import { isShareId } from './shareId';

const fakeClient = () => ({ send: vi.fn() });

const clash = () => Object.assign(new Error('clash'), { name: 'ConditionalCheckFailedException' });

describe('watchlist/shares', () => {
	it('finds a user\'s link through the userId index', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [{ shareId: 'a'.repeat(22), userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' }] });

		expect(await findShareIdForUser('user-1', client)).toBe('a'.repeat(22));
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(QueryCommand);
		expect(command.input).toMatchObject({ IndexName: 'userId-index', ExpressionAttributeValues: { ':userId': 'user-1' } });
	});

	it('returns null when the user has never shared', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [] });

		expect(await findShareIdForUser('user-1', client)).toBeNull();
	});

	it('returns the oldest of two links', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({
			Items: [
				{ shareId: 'b'.repeat(22), userId: 'user-1', createdAt: '2026-01-02T00:00:00.000Z' },
				{ shareId: 'a'.repeat(22), userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' },
			],
		});

		expect(await findShareIdForUser('user-1', client)).toBe('a'.repeat(22));
	});

	it('reads every page of the index', async () => {
		const client = fakeClient();
		client.send
			.mockResolvedValueOnce({ Items: [{ shareId: 'b'.repeat(22), userId: 'user-1', createdAt: '2026-01-02T00:00:00.000Z' }], LastEvaluatedKey: { k: 1 } })
			.mockResolvedValueOnce({ Items: [{ shareId: 'a'.repeat(22), userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' }] });

		expect(await findShareIdForUser('user-1', client)).toBe('a'.repeat(22));
		expect(client.send).toHaveBeenCalledTimes(2);
	});

	it('creates a link with a well-formed ID, only where that ID is unused', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		const shareId = await createShare('user-1', client);

		expect(isShareId(shareId)).toBe(true);
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		expect(command.input).toMatchObject({
			Item: { shareId, userId: 'user-1', createdAt: expect.any(String) },
			ConditionExpression: 'attribute_not_exists(shareId)',
		});
	});

	it('retries with a new ID when the ID is already taken', async () => {
		const client = fakeClient();
		client.send.mockRejectedValueOnce(clash()).mockResolvedValueOnce({});

		const shareId = await createShare('user-1', client);

		expect(client.send).toHaveBeenCalledTimes(2);
		const firstId = client.send.mock.calls[0][0].input.Item.shareId;
		expect(shareId).toBe(client.send.mock.calls[1][0].input.Item.shareId);
		expect(shareId).not.toBe(firstId);
	});

	it('gives up on other errors', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(createShare('user-1', client)).rejects.toThrow('dynamo down');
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
});
