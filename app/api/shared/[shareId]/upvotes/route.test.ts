import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { DELETE, PUT } from './[filmId]/route';
import { GET as GET_OWN } from '@/app/api/upvotes/route';
import { ddb } from '@/lib/dynamodb/client';
import { getUserSub } from '@/lib/cognito/server';
import { fakeUpvoteTables, upvoteRow } from '@/lib/upvotes.fake';
import { getWatchlistEntry } from '@/lib/watchlist/db';
import type { WatchlistEntry } from '@/lib/watchlist';

vi.mock('@/lib/dynamodb/client', () => ({ ddb: { send: vi.fn() }, tableName: (base: string) => `cineflux-${base}` }));
vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/db', () => ({ getWatchlistEntry: vi.fn() }));

const mockedSend = vi.mocked(ddb.send) as unknown as ReturnType<typeof vi.fn>;
const mockedGetUserSub = vi.mocked(getUserSub);
const mockedGetEntry = vi.mocked(getWatchlistEntry);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';
const share = { shareId: SHARE_ID, userId: 'owner', createdAt: '2026-01-01T00:00:00.000Z' };

let tables: ReturnType<typeof fakeUpvoteTables>;

const useRows = (rows: ReturnType<typeof upvoteRow>[]) => {
	tables = fakeUpvoteTables({ shares: [share], rows });
	mockedSend.mockImplementation(tables.send);
};

const entry = (filmId: number, extra: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...extra,
});

const get = (shareId = SHARE_ID) => GET(
	new NextRequest(`http://localhost/api/shared/${shareId}/upvotes`),
	{ params: Promise.resolve({ shareId }) }
);

const write = (method: 'PUT' | 'DELETE', filmId: string, shareId = SHARE_ID) => (method === 'PUT' ? PUT : DELETE)(
	new NextRequest(`http://localhost/api/shared/${shareId}/upvotes/${filmId}`, { method }),
	{ params: Promise.resolve({ shareId, filmId }) }
);

beforeEach(() => {
	mockedSend.mockReset();
	mockedGetUserSub.mockReset().mockResolvedValue('friend');
	mockedGetEntry.mockReset().mockImplementation(async (_userId, filmId) => entry(filmId));
	useRows([]);
});

describe('GET /api/shared/[shareId]/upvotes', () => {
	it('gives 404 for a malformed ID without querying DynamoDB', async () => {
		expect((await get('not-a-share-id')).status).toBe(404);
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it('gives 404 for an unknown link', async () => {
		expect((await get('a'.repeat(22))).status).toBe(404);
	});

	it('counts the owner\'s list for a signed-out visitor, with mine always false', async () => {
		mockedGetUserSub.mockResolvedValue(null);
		useRows([upvoteRow('owner', 1, 'owner'), upvoteRow('owner', 1, 'friend'), upvoteRow('other-owner', 2, 'friend')]);

		const res = await get();

		expect(await res.json()).toEqual({ films: { 1: { count: 2, mine: false } } });
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it('marks a signed-in visitor\'s own upvotes as mine', async () => {
		useRows([upvoteRow('owner', 1, 'owner'), upvoteRow('owner', 2, 'friend')]);

		expect(await (await get()).json()).toEqual({ films: { 1: { count: 1, mine: false }, 2: { count: 1, mine: true } } });
	});

	it('gives the owner opening their own link the same numbers as their own list', async () => {
		mockedGetUserSub.mockResolvedValue('owner');
		useRows([upvoteRow('owner', 1, 'owner'), upvoteRow('owner', 1, 'friend'), upvoteRow('owner', 2, 'friend')]);

		const shared = await (await get()).json();
		const own = await (await GET_OWN(new NextRequest('http://localhost/api/upvotes'))).json();

		expect(shared).toEqual({ films: { 1: { count: 2, mine: true }, 2: { count: 1, mine: false } } });
		expect(shared).toEqual(own);
	});

	it('sends no voter ID, owner ID or date, whatever the rows carry', async () => {
		useRows([upvoteRow('owner', 1, 'friend', { note: 'extra', updatedAt: '2026-02-02T00:00:00.000Z' })]);

		expect(await (await get()).text()).not.toMatch(/friend|owner|2026|extra/);
	});
});

describe('PUT and DELETE /api/shared/[shareId]/upvotes/[filmId]', () => {
	it('gives 404 for a malformed or unknown link', async () => {
		expect((await write('PUT', '1', 'not-a-share-id')).status).toBe(404);
		expect((await write('PUT', '1', 'a'.repeat(22))).status).toBe(404);
		expect((await write('DELETE', '1', 'a'.repeat(22))).status).toBe(404);
	});

	it('gives 400 for a filmId that isn\'t a positive integer', async () => {
		expect((await write('PUT', '0')).status).toBe(400);
		expect((await write('DELETE', 'abc')).status).toBe(400);
	});

	it('needs sign-in', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		expect((await write('PUT', '1')).status).toBe(401);
		expect((await write('DELETE', '1')).status).toBe(401);
		expect(tables.rows).toEqual([]);
	});

	it.each([
		['not on the list', null],
		['removed', entry(1, { removedAt: '2026-02-01T00:00:00.000Z' })],
		['watched', entry(1, { watchedAt: '2026-02-01T00:00:00.000Z' })],
	])('gives 404 for upvoting a film %s', async (_case, onList) => {
		mockedGetEntry.mockResolvedValue(onList);

		expect((await write('PUT', '1')).status).toBe(404);
		expect(tables.rows).toEqual([]);
	});

	it('writes into the owner\'s list with the caller as voter, returning the film\'s new numbers', async () => {
		useRows([upvoteRow('owner', 1, 'owner')]);

		const res = await write('PUT', '1');

		expect(await res.json()).toEqual({ count: 2, mine: true });
		expect(mockedGetEntry).toHaveBeenCalledWith('owner', 1);
		expect(tables.rows).toContainEqual(expect.objectContaining({ ownerId: 'owner', filmId: 1, voterId: 'friend' }));
	});

	it('takes away only the caller\'s upvote, without checking the film', async () => {
		mockedGetEntry.mockResolvedValue(null);
		useRows([upvoteRow('owner', 1, 'owner'), upvoteRow('owner', 1, 'friend')]);

		const res = await write('DELETE', '1');

		expect(await res.json()).toEqual({ count: 1, mine: false });
		expect(tables.rows.map(row => row.voterId)).toEqual(['owner']);
	});

	it('sends only the count and mine', async () => {
		useRows([upvoteRow('owner', 1, 'owner', { extra: 'x' })]);

		expect(Object.keys(await (await write('PUT', '1')).json()).sort()).toEqual(['count', 'mine']);
	});
});
