import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PUT, DELETE } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { getWatchlistEntry, putWatchlistEntry, deleteWatchlistEntry } from '@/lib/watchlist/db';
import { generateFilmTone } from '@/lib/tone/score';
import { getFilmDetails } from '@/lib/tmdb/film';
import type { FilmTone } from '@/lib/watchlist';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({
	getWatchlistEntry: vi.fn(),
	putWatchlistEntry: vi.fn(),
	deleteWatchlistEntry: vi.fn(),
}));
vi.mock('@/lib/tone/score', () => ({ generateFilmTone: vi.fn() }));
vi.mock('@/lib/tmdb/film', () => ({ getFilmDetails: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedGetWatchlistEntry = vi.mocked(getWatchlistEntry);
const mockedPut = vi.mocked(putWatchlistEntry);
const mockedDelete = vi.mocked(deleteWatchlistEntry);
const mockedGenerateFilmTone = vi.mocked(generateFilmTone);
const mockedGetFilmDetails = vi.mocked(getFilmDetails);

const tone: FilmTone = {
	energy: 1,
	impact: -1,
	world: -2,
	stimulus: 0,
	tone: -1,
	logic: 0,
	confidence: 'high',
};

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
	mockedGetWatchlistEntry.mockReset();
	mockedPut.mockReset();
	mockedDelete.mockReset();
	mockedGenerateFilmTone.mockReset();
	// Fails open by default, same as an unreachable TMDB — keeps every test
	// that isn't specifically about genre backfill unaffected by it (no
	// genres end up on the written entry unless a test opts in below).
	mockedGetFilmDetails.mockReset().mockRejectedValue(new Error('not configured for this test'));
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

	it('scores tone via the shared cache and persists it on a genuine new add', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGenerateFilmTone.mockResolvedValue(tone);
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGenerateFilmTone).toHaveBeenCalledWith('27205');
		const written = mockedPut.mock.calls[0][1];
		expect(written.tone).toEqual(tone);
		expect((await res.json()).tone).toEqual(tone);
	});

	it('reuses the existing tone and does not call generateFilmTone on a re-PUT', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone });
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGenerateFilmTone).not.toHaveBeenCalled();
		const written = mockedPut.mock.calls[0][1];
		expect(written.tone).toEqual(tone);
	});

	it('calls generateFilmTone when an existing row has no tone yet', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205 });
		mockedGenerateFilmTone.mockResolvedValue(tone);
		mockedPut.mockResolvedValue(undefined);

		await PUT(putRequest(validBody), { params: params('27205') });

		expect(mockedGenerateFilmTone).toHaveBeenCalledWith('27205');
	});

	it('still writes the entry (without tone) when scoring fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGenerateFilmTone.mockRejectedValue(new Error('openai down'));
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok' });
		const written = mockedPut.mock.calls[0][1];
		expect('tone' in written).toBe(false);
	});

	it('backfills genres from TMDB and persists/returns them on a genuine new add', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGetFilmDetails.mockResolvedValue({ genres: [{ id: 27, name: 'Horror' }, { id: 35, name: 'Comedy' }] } as never);
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGetFilmDetails).toHaveBeenCalledWith('27205');
		const written = mockedPut.mock.calls[0][1];
		expect(written.genres).toEqual(['Horror', 'Comedy']);
		expect((await res.json()).genres).toEqual(['Horror', 'Comedy']);
	});

	it('reuses existing genres and does not call getFilmDetails on a re-PUT', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone, genres: ['Horror'], runtime: 113 });
		mockedPut.mockResolvedValue(undefined);

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGetFilmDetails).not.toHaveBeenCalled();
		const written = mockedPut.mock.calls[0][1];
		expect(written.genres).toEqual(['Horror']);
		expect(written.runtime).toBe(113);
	});

	it('calls getFilmDetails when an existing row has no genres yet', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone });
		mockedGetFilmDetails.mockResolvedValue({ genres: [{ id: 27, name: 'Horror' }] } as never);
		mockedPut.mockResolvedValue(undefined);

		await PUT(putRequest(validBody), { params: params('27205') });

		expect(mockedGetFilmDetails).toHaveBeenCalledWith('27205');
	});

	it('still writes the entry (without genres) when the TMDB fetch fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedPut.mockResolvedValue(undefined);
		// mockedGetFilmDetails already rejects by default (see beforeEach)

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		const written = mockedPut.mock.calls[0][1];
		expect('genres' in written).toBe(false);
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
