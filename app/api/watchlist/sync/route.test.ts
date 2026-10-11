import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { queryWatchlistEntries, writeResolvedWatchlistEntry } from '@/lib/watchlist/db';
import type { WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({ queryWatchlistEntries: vi.fn(), writeResolvedWatchlistEntry: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedQuery = vi.mocked(queryWatchlistEntries);
const mockedWrite = vi.mocked(writeResolvedWatchlistEntry);

const entry: WatchlistEntry = {
	filmId: 27205,
	title: 'Inception',
	year: 2010,
	posterPath: '/poster.jpg',
	addedAt: '2026-01-01T00:00:00.000Z',
};

const request = (body: unknown): NextRequest =>
	new NextRequest('http://localhost/api/watchlist/sync', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

beforeEach(() => {
	mockedGetUserSub.mockReset();
	mockedQuery.mockReset();
	// Resolves against the row the route says it already has, like the real
	// helper does on a write with no conflict.
	mockedWrite.mockReset().mockImplementation(async (_sub, _filmId, resolve, options) => resolve(options?.existing ?? null));
});

describe('POST /api/watchlist/sync', () => {
	it('returns 401 and does nothing else when unauthenticated', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await POST(request({ entries: [] }));

		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ status: 'error', error: 'Unauthorized' });
		expect(mockedQuery).not.toHaveBeenCalled();
		expect(mockedWrite).not.toHaveBeenCalled();
	});

	it('merges local and remote entries and returns them on success', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([]);

		const res = await POST(request({ entries: [entry] }));

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok', entries: [entry] });
		expect(mockedWrite).toHaveBeenCalledWith('user-1', entry.filmId, expect.any(Function), { existing: null });
	});

	it('passes each film\'s queried row as the existing row to resolve against', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([entry]);

		await POST(request({ entries: [] }));

		expect(mockedWrite).toHaveBeenCalledWith('user-1', entry.filmId, expect.any(Function), { existing: entry });
	});

	it('keeps a local removal over an older remote copy, and returns the tombstone', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([entry]);
		const tombstone = { ...entry, removedAt: '2026-02-01T00:00:00.000Z' };

		const res = await POST(request({ entries: [tombstone] }));

		expect(await res.json()).toEqual({ status: 'ok', entries: [tombstone] });
		expect(await mockedWrite.mock.results[0].value).toEqual(tombstone);
	});

	it('re-merges with a row written since the query rather than overwriting it', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([entry]);
		const removedSinceQuery = { ...entry, removedAt: '2026-02-01T00:00:00.000Z' };
		mockedWrite.mockImplementation(async (_sub, _filmId, resolve) => resolve(removedSinceQuery));

		const res = await POST(request({ entries: [entry] }));

		expect((await res.json()).entries).toEqual([removedSinceQuery]);
	});

	it('returns 500 when the DynamoDB query fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockRejectedValue(new Error('dynamo down'));

		const res = await POST(request({ entries: [] }));

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'dynamo down' });
	});
});
