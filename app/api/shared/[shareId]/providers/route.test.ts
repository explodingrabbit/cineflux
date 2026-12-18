import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { ddb } from '@/lib/dynamodb/client';
import { queryWatchlistEntries } from '@/lib/watchlist/db';
import type { WatchlistEntry, WatchlistProvider } from '@/lib/watchlist';

vi.mock('@/lib/dynamodb/client', () => ({ ddb: { send: vi.fn() }, tableName: (base: string) => `cineflux-${base}` }));
vi.mock('@/lib/watchlist/db', () => ({ queryWatchlistEntries: vi.fn() }));

const mockedSend = vi.mocked(ddb.send) as unknown as ReturnType<typeof vi.fn>;
const mockedQuery = vi.mocked(queryWatchlistEntries);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const netflix: WatchlistProvider = { id: 8, name: 'Netflix', logoPath: '/n.png', kind: 'flatrate' };

const entry = (filmId: number, extra: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...extra,
});

const recently = () => new Date(Date.now() - 60_000).toISOString();

const get = (shareId: string, region?: string) => GET(
	new NextRequest(`http://localhost/api/shared/${shareId}/providers${region === undefined ? '' : `?region=${region}`}`),
	{ params: Promise.resolve({ shareId }) }
);

beforeEach(() => {
	mockedSend.mockReset().mockResolvedValue({ Item: { shareId: SHARE_ID, userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' } });
	mockedQuery.mockReset().mockResolvedValue([]);
});

describe('GET /api/shared/[shareId]/providers', () => {
	it('gives 400 for a region that isn\'t two capital letters', async () => {
		for (const region of ['au', 'AUS', 'A1']) {
			expect((await get(SHARE_ID, region)).status).toBe(400);
		}
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it('uses AU when the region is missing or empty', async () => {
		mockedQuery.mockResolvedValue([
			entry(1, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: recently() }),
		]);

		for (const region of [undefined, '']) {
			const res = await get(SHARE_ID, region);
			expect(await res.json()).toEqual({ films: { 1: [netflix] } });
		}
	});

	it('gives 404 for a malformed or unknown ID', async () => {
		expect((await get('nope', 'AU')).status).toBe(404);
		mockedSend.mockResolvedValue({});
		expect((await get(SHARE_ID, 'AU')).status).toBe(404);
	});

	it('returns only films saved for that region and not stale, with no region or date', async () => {
		mockedQuery.mockResolvedValue([
			entry(1, { providers: [{ ...netflix, extra: 'x' } as WatchlistProvider], providersRegion: 'AU', providersFetchedAt: recently() }),
			entry(2, { providers: [netflix], providersRegion: 'US', providersFetchedAt: recently() }),
			entry(3, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: '2020-01-01T00:00:00.000Z' }),
			entry(4),
			entry(5, { providers: [netflix], providersRegion: 'AU', providersFetchedAt: recently(), watchedAt: recently() }),
		]);

		const res = await get(SHARE_ID, 'AU');

		expect(await res.json()).toEqual({ films: { 1: [netflix] } });
	});
});
