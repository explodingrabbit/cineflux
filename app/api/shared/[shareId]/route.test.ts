import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { ddb } from '@/lib/dynamodb/client';
import { queryWatchlistEntries } from '@/lib/watchlist/db';
import { getCachedFilmTone } from '@/lib/cache/dynamodb';
import { generateFilmTone } from '@/lib/tone/score';
import type { FilmTone, WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/dynamodb/client', () => ({ ddb: { send: vi.fn() }, tableName: (base: string) => `cineflux-${base}` }));
vi.mock('@/lib/watchlist/db', () => ({ queryWatchlistEntries: vi.fn() }));
vi.mock('@/lib/cache/dynamodb', () => ({ getCachedFilmTone: vi.fn() }));
vi.mock('@/lib/tone/score', () => ({ generateFilmTone: vi.fn() }));

const mockedSend = vi.mocked(ddb.send) as unknown as ReturnType<typeof vi.fn>;
const mockedQuery = vi.mocked(queryWatchlistEntries);
const mockedGetCachedTone = vi.mocked(getCachedFilmTone);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const tone: FilmTone = { energy: 1, impact: 0, world: 2, stimulus: 1, tone: -1, logic: 2, confidence: 'high' };

const entry = (filmId: number, addedAt: string, extra: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: `/${filmId}.jpg`,
	addedAt,
	...extra,
});

const get = (shareId: string) => GET(
	new NextRequest(`http://localhost/api/shared/${shareId}`),
	{ params: Promise.resolve({ shareId }) }
);

beforeEach(() => {
	mockedSend.mockReset().mockResolvedValue({ Item: { shareId: SHARE_ID, userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' } });
	mockedQuery.mockReset().mockResolvedValue([]);
	mockedGetCachedTone.mockReset().mockResolvedValue(null);
});

describe('GET /api/shared/[shareId]', () => {
	it('gives 404 for a malformed ID without querying DynamoDB', async () => {
		const res = await get('not-a-share-id');

		expect(res.status).toBe(404);
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it('gives 404 for an unknown or stopped link', async () => {
		mockedSend.mockResolvedValue({});

		const res = await get(SHARE_ID);

		expect(res.status).toBe(404);
		expect(mockedQuery).not.toHaveBeenCalled();
	});

	it('opens the list of the user the link belongs to', async () => {
		await get(SHARE_ID);

		expect(mockedQuery).toHaveBeenCalledWith('user-1', expect.anything());
	});

	it('leaves out watched and removed films, newest added first', async () => {
		mockedQuery.mockResolvedValue([
			entry(1, '2026-01-01T00:00:00.000Z'),
			entry(2, '2026-01-03T00:00:00.000Z', { watchedAt: '2026-01-04T00:00:00.000Z' }),
			entry(3, '2026-01-02T00:00:00.000Z', { removedAt: '2026-01-05T00:00:00.000Z' }),
			entry(4, '2026-01-06T00:00:00.000Z'),
		]);

		const res = await get(SHARE_ID);

		const { films } = await res.json();
		expect(films.map((film: { filmId: number }) => film.filmId)).toEqual([4, 1]);
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it('sends only the listed fields, whatever else the entry carries', async () => {
		mockedQuery.mockResolvedValue([entry(1, '2026-01-01T00:00:00.000Z', {
			genres: ['Drama'],
			runtime: 120,
			tone,
			providers: [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' }],
			providersRegion: 'AU',
			providersFetchedAt: '2026-01-02T00:00:00.000Z',
			lastAddedAt: '2026-01-03T00:00:00.000Z',
			somethingAddedLater: 'secret',
		})]);

		const res = await get(SHARE_ID);

		expect(await res.json()).toEqual({
			name: null,
			films: [{ filmId: 1, title: 'Film 1', year: 2000, posterPath: '/1.jpg', genres: ['Drama'], runtime: 120, tone }],
		});
	});

	it('sends the link\'s name, and nothing else about the link', async () => {
		mockedSend.mockResolvedValue({ Item: { shareId: SHARE_ID, userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z', name: 'Sam’s watchlist' } });

		const res = await get(SHARE_ID);

		expect(await res.json()).toEqual({ name: 'Sam’s watchlist', films: [] });
	});

	it('fills a missing score from the cache, and never waits on a fresh score', async () => {
		mockedQuery.mockResolvedValue([entry(1, '2026-01-02T00:00:00.000Z'), entry(2, '2026-01-01T00:00:00.000Z')]);
		mockedGetCachedTone.mockImplementation(async filmId => (filmId === '1' ? tone : null));

		const res = await get(SHARE_ID);

		const { films } = await res.json();
		expect(films[0].tone).toEqual(tone);
		expect(films[1].tone).toBeUndefined();
		expect(generateFilmTone).not.toHaveBeenCalled();
	});
});
