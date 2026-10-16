import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { queryWatchlistEntries, writeResolvedWatchlistEntry } from '@/lib/watchlist/db';
import { getCachedFilmTone } from '@/lib/cache/dynamodb';
import type { FilmTone, WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({ queryWatchlistEntries: vi.fn(), writeResolvedWatchlistEntry: vi.fn() }));
vi.mock('@/lib/cache/dynamodb', () => ({ getCachedFilmTone: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedQuery = vi.mocked(queryWatchlistEntries);
const mockedWrite = vi.mocked(writeResolvedWatchlistEntry);
const mockedGetCachedTone = vi.mocked(getCachedFilmTone);

const tone: FilmTone = { energy: 1, impact: 0, world: 2, stimulus: 1, tone: -1, logic: 2, confidence: 'high' };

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
	mockedGetCachedTone.mockReset().mockResolvedValue(null);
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

	it('fills a live entry\'s missing tone from the shared tone cache', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([entry]);
		mockedGetCachedTone.mockResolvedValue(tone);

		const res = await POST(request({ entries: [] }));

		expect(mockedGetCachedTone).toHaveBeenCalledWith(String(entry.filmId));
		expect((await res.json()).entries).toEqual([{ ...entry, tone }]);
	});

	it('leaves a missing tone missing on a cache miss', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([entry]);

		const res = await POST(request({ entries: [] }));

		expect((await res.json()).entries).toEqual([entry]);
	});

	it('skips the cache for entries that already have a tone, and for tombstones', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([
			{ ...entry, tone },
			{ ...entry, filmId: 1, removedAt: '2026-02-01T00:00:00.000Z' },
		]);

		await POST(request({ entries: [] }));

		expect(mockedGetCachedTone).not.toHaveBeenCalled();
	});

	it('returns a generic 500 and logs the error when the DynamoDB query fails', async () => {
		const error = new Error('dynamo down');
		const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockRejectedValue(error);

		const res = await POST(request({ entries: [] }));

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'Failed to sync watchlist' });
		expect(logError).toHaveBeenCalledWith(expect.stringContaining('Failed to sync watchlist'), error);
		logError.mockRestore();
	});
});
