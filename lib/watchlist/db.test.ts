import { describe, expect, it, vi } from 'vitest';
import { QueryCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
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

	it('toItem/fromItem round-trip an attribute this app does not model, e.g. tone', () => {
		const withTone = { ...entry, tone: { energy: 2, impact: -1 } };
		const item = toItem('user-1', withTone);
		expect(item.tone).toEqual({ energy: 2, impact: -1 });
		expect(fromItem(item)).toEqual(withTone);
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

	it('putWatchlistEntry sends an Update keyed by userId + stringified filmId', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', entry, client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(UpdateCommand);
		expect(command.input.Key).toEqual({ userId: 'user-1', filmId: '27205' });
	});

	it('putWatchlistEntry only SETs the fields on the entry, never a full Item replace', async () => {
		// An UpdateCommand only touches the attributes named in its
		// UpdateExpression — unlike a PutCommand's Item, there's no way for
		// this call to describe (and thus wipe) an attribute the row already
		// has that this version of the app doesn't model.
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', entry, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.Item).toBeUndefined();
		expect(command.input.UpdateExpression).toBe(
			'SET #title = :title, #year = :year, #posterPath = :posterPath, #addedAt = :addedAt REMOVE #watchedAt'
		);
		expect(command.input.ExpressionAttributeNames).toEqual({
			'#title': 'title',
			'#year': 'year',
			'#posterPath': 'posterPath',
			'#addedAt': 'addedAt',
			'#watchedAt': 'watchedAt',
		});
		expect(command.input.ExpressionAttributeValues).toEqual({
			':title': 'Inception',
			':year': 2010,
			':posterPath': '/poster.jpg',
			':addedAt': '2026-01-01T00:00:00.000Z',
		});
	});

	it('putWatchlistEntry SETs watchedAt when the entry has one', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const watched = { ...entry, watchedAt: '2026-02-01T00:00:00.000Z' };

		await putWatchlistEntry('user-1', watched, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).toBe(
			'SET #title = :title, #year = :year, #posterPath = :posterPath, #addedAt = :addedAt, #watchedAt = :watchedAt'
		);
		expect(command.input.ExpressionAttributeValues[':watchedAt']).toBe('2026-02-01T00:00:00.000Z');
	});

	it('putWatchlistEntry SETs an attribute this app does not model, e.g. tone, alongside the known ones', async () => {
		// The whole point of building the SET clause from the entry's actual
		// keys instead of a fixed field list: an attribute like `tone` (added
		// by a newer client, or seeded by an import script) gets written
		// through rather than silently dropped.
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const withTone = { ...entry, tone: { energy: 2, impact: -1 } };

		await putWatchlistEntry('user-1', withTone, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).toContain('#tone = :tone');
		expect(command.input.ExpressionAttributeNames['#tone']).toBe('tone');
		expect(command.input.ExpressionAttributeValues[':tone']).toEqual({ energy: 2, impact: -1 });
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
