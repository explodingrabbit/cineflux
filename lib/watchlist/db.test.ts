import { describe, expect, it, vi } from 'vitest';
import { QueryCommand, PutCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { queryWatchlistEntries, putWatchlistEntry, deleteWatchlistEntry, toItem, fromItem } from './db';
import type { WatchlistEntry } from './index';

const fakeClient = () => ({ send: vi.fn() });

const entry: WatchlistEntry = {
	filmId: 27205,
	title: 'Inception',
	year: 2010,
	posterPath: '/poster.jpg',
	addedAt: '2026-01-01T00:00:00.000Z',
};

describe('watchlist/db', () => {
	it('toItem/fromItem round-trip', () => {
		const item = toItem('user-1', entry);
		expect(item).toEqual({ ...entry, userId: 'user-1', filmId: '27205' });
		expect(fromItem(item)).toEqual(entry);
	});

	it('toItem/fromItem round-trip a watched entry', () => {
		const watched: WatchlistEntry = { ...entry, watchedAt: '2026-02-01T00:00:00.000Z' };
		const item = toItem('user-1', watched);
		expect(item.watchedAt).toBe('2026-02-01T00:00:00.000Z');
		expect(fromItem(item)).toEqual(watched);
	});

	it('toItem omits watchedAt entirely (not as undefined) when the entry is unwatched', () => {
		const item = toItem('user-1', entry);
		expect('watchedAt' in item).toBe(false);
	});

	it('queryWatchlistEntries sends a Query on the userId partition key', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [] });

		await queryWatchlistEntries('user-1', client);

		expect(client.send).toHaveBeenCalledTimes(1);
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(QueryCommand);
		expect(command.input.KeyConditionExpression).toBe('userId = :userId');
		expect(command.input.ExpressionAttributeValues).toEqual({ ':userId': 'user-1' });
	});

	it('queryWatchlistEntries maps Items back to WatchlistEntry[]', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [toItem('user-1', entry)] });

		const entries = await queryWatchlistEntries('user-1', client);

		expect(entries).toEqual([entry]);
	});

	it('queryWatchlistEntries returns [] when Items is undefined', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		expect(await queryWatchlistEntries('user-1', client)).toEqual([]);
	});

	it('queryWatchlistEntries returns [] when Items is empty', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [] });

		expect(await queryWatchlistEntries('user-1', client)).toEqual([]);
	});

	it('queryWatchlistEntries propagates a send rejection', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(queryWatchlistEntries('user-1', client)).rejects.toThrow('dynamo down');
	});

	it('putWatchlistEntry sends a Put with the item shape from toItem', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', entry, client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		expect(command.input.Item).toEqual({
			userId: 'user-1',
			filmId: '27205',
			title: 'Inception',
			year: 2010,
			posterPath: '/poster.jpg',
			addedAt: '2026-01-01T00:00:00.000Z',
		});
	});

	it('putWatchlistEntry propagates a send rejection', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(putWatchlistEntry('user-1', entry, client)).rejects.toThrow('dynamo down');
	});

	it('deleteWatchlistEntry sends a Delete keyed by userId + stringified filmId', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await deleteWatchlistEntry('user-1', 27205, client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(DeleteCommand);
		expect(command.input.Key).toEqual({ userId: 'user-1', filmId: '27205' });
	});

	it('deleteWatchlistEntry propagates a send rejection', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(deleteWatchlistEntry('user-1', 27205, client)).rejects.toThrow('dynamo down');
	});
});
