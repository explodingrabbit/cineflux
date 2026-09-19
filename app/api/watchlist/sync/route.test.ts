import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { queryWatchlistEntries, putWatchlistEntry } from '@/lib/watchlist/db';
import type { WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({ queryWatchlistEntries: vi.fn(), putWatchlistEntry: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedQuery = vi.mocked(queryWatchlistEntries);
const mockedPut = vi.mocked(putWatchlistEntry);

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
	mockedPut.mockReset();
});

describe('POST /api/watchlist/sync', () => {
	it('returns 401 and does nothing else when unauthenticated', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await POST(request({ entries: [] }));

		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ status: 'error', error: 'Unauthorized' });
		expect(mockedQuery).not.toHaveBeenCalled();
		expect(mockedPut).not.toHaveBeenCalled();
	});

	it('merges local and remote entries and returns them on success', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockResolvedValue([]);
		mockedPut.mockResolvedValue(undefined);

		const res = await POST(request({ entries: [entry] }));

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok', entries: [entry] });
		expect(mockedPut).toHaveBeenCalledWith('user-1', entry);
	});

	it('returns 500 when the DynamoDB query fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedQuery.mockRejectedValue(new Error('dynamo down'));

		const res = await POST(request({ entries: [] }));

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'dynamo down' });
	});
});
