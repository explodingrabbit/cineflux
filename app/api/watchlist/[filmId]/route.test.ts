import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PUT, DELETE } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { putWatchlistEntry, deleteWatchlistEntry } from '@/lib/watchlist/db';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({ putWatchlistEntry: vi.fn(), deleteWatchlistEntry: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedPut = vi.mocked(putWatchlistEntry);
const mockedDelete = vi.mocked(deleteWatchlistEntry);

const params = (filmId: string) => Promise.resolve({ filmId });

const putRequest = (body: unknown): NextRequest =>
	new NextRequest('http://localhost/api/watchlist/27205', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

const deleteRequest = (): NextRequest =>
	new NextRequest('http://localhost/api/watchlist/27205', { method: 'DELETE' });

beforeEach(() => {
	mockedGetUserSub.mockReset();
	mockedPut.mockReset();
	mockedDelete.mockReset();
});

describe('PUT /api/watchlist/[filmId]', () => {
	const validBody = { title: 'Inception', year: 2010, posterPath: '/poster.jpg', addedAt: '2026-01-01T00:00:00.000Z' };

	it('returns 401 when unauthenticated', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(401);
		expect(mockedPut).not.toHaveBeenCalled();
	});

	it('returns 400 for a non-numeric filmId', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest(validBody), { params: params('not-a-number') });

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ status: 'error', error: 'Invalid filmId' });
		expect(mockedPut).not.toHaveBeenCalled();
	});

	it('returns 400 when title or addedAt is missing', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest({ year: 2010 }), { params: params('27205') });

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ status: 'error', error: 'Missing title or addedAt' });
		expect(mockedPut).not.toHaveBeenCalled();
	});

	it('puts the entry and returns 200 on success', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok' });
		expect(mockedPut).toHaveBeenCalledWith('user-1', {
			filmId: 27205,
			title: 'Inception',
			year: 2010,
			posterPath: '/poster.jpg',
			addedAt: '2026-01-01T00:00:00.000Z',
		});
	});

	it('returns 500 when the write fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedPut.mockRejectedValue(new Error('dynamo down'));

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'dynamo down' });
	});

	it('passes a string watchedAt through to the write', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedPut).toHaveBeenCalledWith('user-1', {
			filmId: 27205,
			title: 'Inception',
			year: 2010,
			posterPath: '/poster.jpg',
			addedAt: '2026-01-01T00:00:00.000Z',
			watchedAt: '2026-02-01T00:00:00.000Z',
		});
	});

	it('omits watchedAt from the write (clearing it) when the body has none — un-watching', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedPut.mockResolvedValue(undefined);

		await PUT(putRequest(validBody), { params: params('27205') });

		const written = mockedPut.mock.calls[0][1];
		expect('watchedAt' in written).toBe(false);
	});

	it('ignores a non-string watchedAt in the body', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedPut.mockResolvedValue(undefined);

		await PUT(putRequest({ ...validBody, watchedAt: 12345 }), { params: params('27205') });

		const written = mockedPut.mock.calls[0][1];
		expect('watchedAt' in written).toBe(false);
	});
});

describe('DELETE /api/watchlist/[filmId]', () => {
	it('returns 401 when unauthenticated', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await DELETE(deleteRequest(), { params: params('27205') });

		expect(res.status).toBe(401);
		expect(mockedDelete).not.toHaveBeenCalled();
	});

	it('returns 400 for a non-numeric filmId', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await DELETE(deleteRequest(), { params: params('not-a-number') });

		expect(res.status).toBe(400);
		expect(mockedDelete).not.toHaveBeenCalled();
	});

	it('deletes the entry and returns 200 on success', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedDelete.mockResolvedValue(undefined);

		const res = await DELETE(deleteRequest(), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok' });
		expect(mockedDelete).toHaveBeenCalledWith('user-1', 27205);
	});

	it('returns 500 when the delete fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedDelete.mockRejectedValue(new Error('dynamo down'));

		const res = await DELETE(deleteRequest(), { params: params('27205') });

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'dynamo down' });
	});
});
