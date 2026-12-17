import { describe, expect, it, vi } from 'vitest';
import { GetCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { getWatchlistEntry, queryWatchlistEntries, putWatchlistEntry, writeResolvedWatchlistEntry, toItem, fromItem } from './db';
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
	logic: 0,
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

	it('toItem/fromItem round-trip an attribute this app does not model as a named field', () => {
		const withExtra = { ...entry, someFutureField: 'x' };
		const item = toItem('user-1', withExtra);
		expect(item.someFutureField).toBe('x');
		expect(fromItem(item)).toEqual(withExtra);
	});

	it('toItem/fromItem round-trip an entry with genres', () => {
		const withGenres: WatchlistEntry = { ...entry, genres: ['Horror', 'Comedy'] };
		const item = toItem('user-1', withGenres);
		expect(item.genres).toEqual(['Horror', 'Comedy']);
		expect(fromItem(item)).toEqual(withGenres);
	});

	it('toItem omits genres entirely (not as undefined) when absent', () => {
		const item = toItem('user-1', entry);
		expect('genres' in item).toBe(false);
	});

	it('toItem/fromItem preserve an empty genres array as a distinct, resolved state', () => {
		const noGenres: WatchlistEntry = { ...entry, genres: [] };
		const item = toItem('user-1', noGenres);
		expect(item.genres).toEqual([]);
		expect(fromItem(item)).toEqual(noGenres);
	});

	it('getWatchlistEntry sends a Get keyed by userId + stringified filmId', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Item: undefined });

		await getWatchlistEntry('user-1', 27205, client);

		expect(client.send).toHaveBeenCalledTimes(1);
		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(GetCommand);
		expect(command.input.Key).toEqual({ userId: 'user-1', filmId: '27205' });
		expect(command.input.ConsistentRead).toBe(true);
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

	it('queryWatchlistEntries reads consistently, since the sync route skips writes for rows it reads as unchanged', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({ Items: [] });

		await queryWatchlistEntries('user-1', client);

		expect(client.send.mock.calls[0][0].input.ConsistentRead).toBe(true);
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

	describe('queryWatchlistEntries paging', () => {
		const film = (filmId: number): WatchlistEntry => ({ ...entry, filmId, title: `Film ${filmId}` });
		const page = (entries: WatchlistEntry[], lastKey?: number) => ({
			Items: entries.map(e => toItem('user-1', e)),
			...(lastKey !== undefined ? { LastEvaluatedKey: { userId: 'user-1', filmId: String(lastKey) } } : {}),
		});

		it('follows LastEvaluatedKey and returns every page in order', async () => {
			const client = fakeClient();
			client.send
				.mockResolvedValueOnce(page([film(1), film(2)], 2))
				.mockResolvedValueOnce(page([film(3)]));

			const entries = await queryWatchlistEntries('user-1', client);

			expect(entries).toEqual([film(1), film(2), film(3)]);
			expect(client.send).toHaveBeenCalledTimes(2);
			expect(client.send.mock.calls[0][0].input.ExclusiveStartKey).toBeUndefined();
			expect(client.send.mock.calls[1][0].input.ExclusiveStartKey).toEqual({ userId: 'user-1', filmId: '2' });
		});

		it('reads every page consistently with the same key condition', async () => {
			const client = fakeClient();
			client.send
				.mockResolvedValueOnce(page([film(1)], 1))
				.mockResolvedValueOnce(page([film(2)]));

			await queryWatchlistEntries('user-1', client);

			for (const [command] of client.send.mock.calls) {
				expect(command).toBeInstanceOf(QueryCommand);
				expect(command.input.ConsistentRead).toBe(true);
				expect(command.input.KeyConditionExpression).toBe('userId = :userId');
				expect(command.input.ExpressionAttributeValues).toEqual({ ':userId': 'user-1' });
			}
		});

		it('keeps going past an empty page that still has a LastEvaluatedKey', async () => {
			const client = fakeClient();
			client.send
				.mockResolvedValueOnce(page([film(1)], 1))
				.mockResolvedValueOnce({ LastEvaluatedKey: { userId: 'user-1', filmId: '5' } })
				.mockResolvedValueOnce(page([film(9)]));

			const entries = await queryWatchlistEntries('user-1', client);

			expect(entries).toEqual([film(1), film(9)]);
			expect(client.send).toHaveBeenCalledTimes(3);
			expect(client.send.mock.calls[2][0].input.ExclusiveStartKey).toEqual({ userId: 'user-1', filmId: '5' });
		});

		it('rejects rather than returning a partial list when a later page fails', async () => {
			const client = fakeClient();
			client.send
				.mockResolvedValueOnce(page([film(1)], 1))
				.mockRejectedValueOnce(new Error('dynamo down'));

			await expect(queryWatchlistEntries('user-1', client)).rejects.toThrow('dynamo down');
		});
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
			'SET #title = :title, #year = :year, #posterPath = :posterPath, #addedAt = :addedAt REMOVE #watchedAt, #lastAddedAt, #watchedOnly'
		);
		expect(command.input.ExpressionAttributeNames).toEqual({
			'#title': 'title',
			'#year': 'year',
			'#posterPath': 'posterPath',
			'#addedAt': 'addedAt',
			'#watchedAt': 'watchedAt',
			'#lastAddedAt': 'lastAddedAt',
			'#watchedOnly': 'watchedOnly',
		});
		expect(command.input.ConditionExpression).toBeUndefined();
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
			'SET #title = :title, #year = :year, #posterPath = :posterPath, #addedAt = :addedAt, #watchedAt = :watchedAt REMOVE #lastAddedAt, #watchedOnly'
		);
		expect(command.input.ExpressionAttributeValues[':watchedAt']).toBe('2026-02-01T00:00:00.000Z');
	});

	it('putWatchlistEntry SETs watchedOnly when the entry has it, and REMOVEs it when not', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const watched = { ...entry, watchedAt: '2026-02-01T00:00:00.000Z' };

		await putWatchlistEntry('user-1', { ...watched, watchedOnly: true }, client);
		await putWatchlistEntry('user-1', watched, client);

		const [withFlag, withoutFlag] = client.send.mock.calls.map(call => call[0]);
		expect(withFlag.input.UpdateExpression).toContain('#watchedOnly = :watchedOnly');
		expect(withFlag.input.ExpressionAttributeValues[':watchedOnly']).toBe(true);
		expect(withoutFlag.input.UpdateExpression).toMatch(/REMOVE .*#watchedOnly/);
	});

	it('putWatchlistEntry SETs an attribute this app does not model, alongside the known ones', async () => {
		// The whole point of building the SET clause from the entry's actual
		// keys instead of a fixed field list: an attribute like this (added by
		// a newer client, or seeded by an import script) gets written through
		// rather than silently dropped.
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const withExtra = { ...entry, someFutureField: 'x' };

		await putWatchlistEntry('user-1', withExtra, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).toContain('#someFutureField = :someFutureField');
		expect(command.input.ExpressionAttributeNames['#someFutureField']).toBe('someFutureField');
		expect(command.input.ExpressionAttributeValues[':someFutureField']).toBe('x');
	});

	it('putWatchlistEntry SETs tone alongside the known fields when the entry has one', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const scored: WatchlistEntry = { ...entry, tone };

		await putWatchlistEntry('user-1', scored, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).toContain('#tone = :tone');
		expect(command.input.ExpressionAttributeNames['#tone']).toBe('tone');
		expect(command.input.ExpressionAttributeValues[':tone']).toEqual(tone);
	});

	it('putWatchlistEntry SETs genres alongside the known fields when the entry has them', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const withGenres: WatchlistEntry = { ...entry, genres: ['Horror', 'Comedy'] };

		await putWatchlistEntry('user-1', withGenres, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).toContain('#genres = :genres');
		expect(command.input.ExpressionAttributeNames['#genres']).toBe('genres');
		expect(command.input.ExpressionAttributeValues[':genres']).toEqual(['Horror', 'Comedy']);
	});

	it('putWatchlistEntry propagates a send rejection', async () => {
		const client = fakeClient();
		client.send.mockRejectedValue(new Error('dynamo down'));

		await expect(putWatchlistEntry('user-1', entry, client)).rejects.toThrow('dynamo down');
	});

	it('putWatchlistEntry never REMOVEs removedAt, so an unconditional write cannot undo a removal', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', entry, client);

		const command = client.send.mock.calls[0][0];
		expect(command.input.UpdateExpression).not.toContain('#removedAt');
	});

	it('putWatchlistEntry SETs removedAt for a tombstone, leaving the row in place', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', { ...entry, removedAt: '2026-02-01T00:00:00.000Z' }, client);

		const command = client.send.mock.calls[0][0];
		expect(command).toBeInstanceOf(UpdateCommand);
		expect(command.input.UpdateExpression).toContain('#removedAt = :removedAt');
		expect(command.input.UpdateExpression).not.toMatch(/REMOVE.*#removedAt/);
	});

	it('putWatchlistEntry with expected: null only writes if there is no row yet', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});

		await putWatchlistEntry('user-1', entry, client, null);

		const command = client.send.mock.calls[0][0];
		expect(command.input.ConditionExpression).toBe('attribute_not_exists(#filmId)');
		expect(command.input.ExpressionAttributeNames['#filmId']).toBe('filmId');
	});

	it('putWatchlistEntry with an expected entry guards every lifecycle field against changing', async () => {
		const client = fakeClient();
		client.send.mockResolvedValue({});
		const expected = { ...entry, watchedAt: '2026-01-05T00:00:00.000Z' };

		await putWatchlistEntry('user-1', { ...entry, removedAt: '2026-02-01T00:00:00.000Z' }, client, expected);

		const command = client.send.mock.calls[0][0];
		expect(command.input.ConditionExpression).toBe(
			'#addedAt = :expected_addedAt AND #watchedAt = :expected_watchedAt'
			+ ' AND attribute_not_exists(#lastAddedAt) AND attribute_not_exists(#watchedOnly) AND attribute_not_exists(#removedAt)'
		);
		expect(command.input.ExpressionAttributeValues[':expected_addedAt']).toBe('2026-01-01T00:00:00.000Z');
		expect(command.input.ExpressionAttributeValues[':expected_watchedAt']).toBe('2026-01-05T00:00:00.000Z');
	});

	describe('writeResolvedWatchlistEntry', () => {
		const conflict = () => Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' });
		const asItem = (e: WatchlistEntry) => toItem('user-1', e);

		it('reads the row, writes the resolved entry conditionally on it, and returns it', async () => {
			const client = fakeClient();
			client.send
				.mockResolvedValueOnce({ Item: asItem(entry) })
				.mockResolvedValueOnce({});
			const removed = { ...entry, removedAt: '2026-02-01T00:00:00.000Z' };

			const result = await writeResolvedWatchlistEntry('user-1', entry.filmId, () => removed, { client });

			expect(result).toEqual(removed);
			expect(client.send.mock.calls[0][0]).toBeInstanceOf(GetCommand);
			const write = client.send.mock.calls[1][0];
			expect(write).toBeInstanceOf(UpdateCommand);
			expect(write.input.ConditionExpression).toContain('#addedAt = :expected_addedAt');
		});

		it('skips the read when given the existing row', async () => {
			const client = fakeClient();
			client.send.mockResolvedValue({});

			await writeResolvedWatchlistEntry('user-1', entry.filmId, () => entry, { client, existing: null });

			expect(client.send).toHaveBeenCalledTimes(1);
			expect(client.send.mock.calls[0][0].input.ConditionExpression).toBe('attribute_not_exists(#filmId)');
		});

		it('skips the write when the resolved entry matches the row', async () => {
			const client = fakeClient();

			const result = await writeResolvedWatchlistEntry('user-1', entry.filmId, current => ({ ...current! }), {
				client,
				existing: entry,
			});

			expect(client.send).not.toHaveBeenCalled();
			expect(result).toEqual(entry);
		});

		it('re-reads and resolves against the newer row after a conditional-check conflict', async () => {
			const client = fakeClient();
			const newer = { ...entry, removedAt: '2026-03-01T00:00:00.000Z' };
			client.send
				.mockRejectedValueOnce(conflict())
				.mockResolvedValueOnce({ Item: asItem(newer) })
				.mockResolvedValueOnce({});
			const resolve = vi.fn((current: WatchlistEntry | null) => ({ ...(current ?? entry), title: 'Resolved' }));

			const result = await writeResolvedWatchlistEntry('user-1', entry.filmId, resolve, { client, existing: entry });

			expect(resolve).toHaveBeenNthCalledWith(1, entry);
			expect(resolve).toHaveBeenNthCalledWith(2, newer);
			expect(result).toEqual({ ...newer, title: 'Resolved' });
			expect(client.send.mock.calls[2][0].input.ExpressionAttributeValues[':expected_removedAt']).toBe('2026-03-01T00:00:00.000Z');
		});

		it('gives up after repeated conflicts', async () => {
			const client = fakeClient();
			client.send.mockImplementation(async (command: unknown) => {
				if (command instanceof GetCommand) return { Item: asItem(entry) };
				throw conflict();
			});

			await expect(writeResolvedWatchlistEntry('user-1', entry.filmId, () => ({ ...entry, title: 'x' }), {
				client,
				existing: entry,
			})).rejects.toThrow('The conditional request failed');
			expect(client.send.mock.calls.filter(([command]) => command instanceof UpdateCommand)).toHaveLength(5);
		});

		it('propagates a non-conflict error without retrying', async () => {
			const client = fakeClient();
			client.send.mockRejectedValue(new Error('dynamo down'));

			await expect(writeResolvedWatchlistEntry('user-1', entry.filmId, () => entry, { client, existing: null }))
				.rejects.toThrow('dynamo down');
			expect(client.send).toHaveBeenCalledTimes(1);
		});
	});
});
