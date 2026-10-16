import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PUT } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { getWatchlistEntry, writeResolvedWatchlistEntry } from '@/lib/watchlist/db';
import { generateFilmTone } from '@/lib/tone/score';
import { getFilmDetails } from '@/lib/tmdb/film';
import type { FilmTone, WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({
	getWatchlistEntry: vi.fn(),
	writeResolvedWatchlistEntry: vi.fn(),
}));
vi.mock('@/lib/tone/score', () => ({ generateFilmTone: vi.fn() }));
vi.mock('@/lib/tmdb/film', () => ({ getFilmDetails: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedGetWatchlistEntry = vi.mocked(getWatchlistEntry);
const mockedWrite = vi.mocked(writeResolvedWatchlistEntry);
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

// What the route's resolve callback produced against the row it read —
// i.e. what would be stored.
const writtenEntry = (): Promise<WatchlistEntry> => mockedWrite.mock.results[0].value;

beforeEach(() => {
	mockedGetUserSub.mockReset();
	mockedGetWatchlistEntry.mockReset();
	mockedWrite.mockReset().mockImplementation(async (_sub, _filmId, resolve, options) => resolve(options?.existing ?? null));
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
		expect(mockedWrite).not.toHaveBeenCalled();
	});

	it('returns 400 for a non-numeric filmId', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest(validBody), { params: params('not-a-number') });

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ status: 'error', error: 'Invalid filmId' });
		expect(mockedWrite).not.toHaveBeenCalled();
	});

	it('returns 400 when title or addedAt is missing', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest({ year: 2010 }), { params: params('27205') });

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ status: 'error', error: 'Missing title or addedAt' });
		expect(mockedWrite).not.toHaveBeenCalled();
	});

	it('puts the entry and returns 200 on success', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		const expected = {
			filmId: 27205,
			title: 'Inception',
			year: 2010,
			posterPath: '/poster.jpg',
			addedAt: '2026-01-01T00:00:00.000Z',
		};
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok', entry: expected });
		expect(mockedWrite).toHaveBeenCalledWith('user-1', 27205, expect.any(Function), { existing: undefined });
		expect(await writtenEntry()).toEqual(expected);
	});

	it('returns a generic 500 and logs the error when the write fails', async () => {
		const error = new Error('dynamo down');
		const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedWrite.mockRejectedValue(error);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'Failed to save watchlist entry' });
		expect(logError).toHaveBeenCalledWith(expect.stringContaining('Failed to save watchlist entry'), error);
		logError.mockRestore();
	});

	it('passes a string watchedAt through to the write', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(await writtenEntry()).toEqual({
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

		await PUT(putRequest(validBody), { params: params('27205') });

		const written = await writtenEntry();
		expect('watchedAt' in written).toBe(false);
	});

	it('ignores a non-string watchedAt in the body', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');

		await PUT(putRequest({ ...validBody, watchedAt: 12345 }), { params: params('27205') });

		const written = await writtenEntry();
		expect('watchedAt' in written).toBe(false);
	});

	it('scores tone via the shared cache and persists it on a genuine new add', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGenerateFilmTone.mockResolvedValue(tone);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGenerateFilmTone).toHaveBeenCalledWith('27205');
		const written = await writtenEntry();
		expect(written.tone).toEqual(tone);
		expect((await res.json()).entry.tone).toEqual(tone);
	});

	it('reuses the existing tone and does not call generateFilmTone on a re-PUT', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone });

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGenerateFilmTone).not.toHaveBeenCalled();
		const written = await writtenEntry();
		expect(written.tone).toEqual(tone);
	});

	it('calls generateFilmTone when an existing row has no tone yet', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205 });
		mockedGenerateFilmTone.mockResolvedValue(tone);

		await PUT(putRequest(validBody), { params: params('27205') });

		expect(mockedGenerateFilmTone).toHaveBeenCalledWith('27205');
	});

	it('still writes the entry (without tone) when scoring fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGenerateFilmTone.mockRejectedValue(new Error('openai down'));

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect((await res.json()).entry.tone).toBeUndefined();
		const written = await writtenEntry();
		expect('tone' in written).toBe(false);
	});

	it('backfills genres from TMDB and persists/returns them on a genuine new add', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		mockedGetFilmDetails.mockResolvedValue({ genres: [{ id: 27, name: 'Horror' }, { id: 35, name: 'Comedy' }] } as never);

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGetFilmDetails).toHaveBeenCalledWith('27205');
		const written = await writtenEntry();
		expect(written.genres).toEqual(['Horror', 'Comedy']);
		expect((await res.json()).entry.genres).toEqual(['Horror', 'Comedy']);
	});

	it('reuses existing genres and does not call getFilmDetails on a re-PUT', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone, genres: ['Horror'], runtime: 113 });

		const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-02-01T00:00:00.000Z' }), { params: params('27205') });

		expect(res.status).toBe(200);
		expect(mockedGetFilmDetails).not.toHaveBeenCalled();
		const written = await writtenEntry();
		expect(written.genres).toEqual(['Horror']);
		expect(written.runtime).toBe(113);
	});

	it('calls getFilmDetails when an existing row has no genres yet', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone });
		mockedGetFilmDetails.mockResolvedValue({ genres: [{ id: 27, name: 'Horror' }] } as never);

		await PUT(putRequest(validBody), { params: params('27205') });

		expect(mockedGetFilmDetails).toHaveBeenCalledWith('27205');
	});

	it('still writes the entry (without genres) when the TMDB fetch fails', async () => {
		mockedGetUserSub.mockResolvedValue('user-1');
		mockedGetWatchlistEntry.mockResolvedValue(null);
		// mockedGetFilmDetails already rejects by default (see beforeEach)

		const res = await PUT(putRequest(validBody), { params: params('27205') });

		expect(res.status).toBe(200);
		const written = await writtenEntry();
		expect('genres' in written).toBe(false);
	});

	describe('removal and stale writes', () => {
		const removedAt = '2026-03-01T00:00:00.000Z';

		it('stores a removal as a tombstone row, without scoring or fetching anything', async () => {
			mockedGetUserSub.mockResolvedValue('user-1');
			mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205 });

			const res = await PUT(putRequest({ ...validBody, removedAt }), { params: params('27205') });

			expect(res.status).toBe(200);
			expect((await writtenEntry()).removedAt).toBe(removedAt);
			expect((await res.json()).entry.removedAt).toBe(removedAt);
			expect(mockedGenerateFilmTone).not.toHaveBeenCalled();
			expect(mockedGetFilmDetails).not.toHaveBeenCalled();
		});

		it('ignores a non-string removedAt in the body', async () => {
			mockedGetUserSub.mockResolvedValue('user-1');
			mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone });

			await PUT(putRequest({ ...validBody, removedAt: 12345 }), { params: params('27205') });

			expect('removedAt' in await writtenEntry()).toBe(false);
		});

		it('keeps a newer removal when a stale device writes its older live copy, and returns the tombstone', async () => {
			mockedGetUserSub.mockResolvedValue('user-1');
			mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone, removedAt });

			const res = await PUT(putRequest({ ...validBody, watchedAt: '2026-03-05T00:00:00.000Z' }), { params: params('27205') });

			const written = await writtenEntry();
			expect(written.removedAt).toBe(removedAt);
			expect(written.watchedAt).toBeUndefined();
			expect((await res.json()).entry.removedAt).toBe(removedAt);
			expect(mockedGenerateFilmTone).not.toHaveBeenCalled();
		});

		it('re-adds a removed film, reusing its tone rather than re-scoring', async () => {
			mockedGetUserSub.mockResolvedValue('user-1');
			mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone, genres: ['Horror'], runtime: 113, removedAt });
			const readdedAt = '2026-04-01T00:00:00.000Z';

			const res = await PUT(putRequest({ ...validBody, addedAt: readdedAt, removedAt }), { params: params('27205') });

			const written = await writtenEntry();
			expect(written.addedAt).toBe(readdedAt);
			expect(written.removedAt).toBe(removedAt);
			expect(written.tone).toEqual(tone);
			expect(mockedGenerateFilmTone).not.toHaveBeenCalled();
			expect((await res.json()).entry.tone).toEqual(tone);
		});

		it('lets an un-watch replace a watched row rather than OR-ing with it', async () => {
			mockedGetUserSub.mockResolvedValue('user-1');
			mockedGetWatchlistEntry.mockResolvedValue({ ...validBody, filmId: 27205, tone, watchedAt: '2026-02-01T00:00:00.000Z' });

			await PUT(putRequest(validBody), { params: params('27205') });

			expect((await writtenEntry()).watchedAt).toBeUndefined();
		});
	});
});
