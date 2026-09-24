import { describe, expect, it, vi } from 'vitest';
import { GetCommand, QueryCommand, PutCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { getWatchlistEntry, queryWatchlistEntries, putWatchlistEntry, deleteWatchlistEntry, toItem, fromItem } from './db';
import type { WatchlistEntry, FilmTone } from './index';

const fakeClient = () => ({ send: vi.fn() });

const entry: WatchlistEntry = {
	filmId: 27205,
	title: 'Inception',
	year: 2010,
	posterPath: '/poster.jpg',
	addedAt: '2026-01-01T00:00:00.000Z',
};

const tone: FilmTone = {
	energy: 1,
	impact: -1,
	world: -2,
	stimulus: 0,
	tone: -1,
	structure: 0,
	confidence: 'high',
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

	it('toItem/fromItem round-trip an entry with a tone score', () => {
		const scored: WatchlistEntry = { ...entry, tone };
		const item = toItem('user-1', scored);
		expect(item.tone).toEqual(tone);
		expect(fromItem(item)).toEqual(scored);
	});

	it('toItem omits tone entirely (not as undefined) when absent', () => {
		const item = toItem('user-1', entry);
		expect('tone' in item).toBe(false);
	});

	it('getWatchlistEntry sends a Get keyed by userId + stringified filmId', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Item: undefined });

		await getWatchlistEntry('user-1', 27205, client);

		expect(client.send).toHaveBeenCalledTimes(1);
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(GetCommand);
		expect(command.input.Key).toEqual({ userId: 'user-1', filmId: '27205' });
	});

	it('getWatchlistEntry returns null when Item is undefined', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		expect(await getWatchlistEntry('user-1', 27205, client)).toBeNull();
	});

	it('getWatchlistEntry maps a tone-bearing Item back to WatchlistEntry', async () => {
		const client = fakeClient();
		const scored: WatchlistEntry = { ...entry, tone };
		client.send.mockResolvedValue({ Item: toItem('user-1', scored) });

		expect(await getWatchlistEntry('user-1', 27205, client)).toEqual(scored);
	});

	it('getWatchlistEntry propagates a send rejection', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(getWatchlistEntry('user-1', 27205, client)).rejects.toThrow('dynamo down');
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
