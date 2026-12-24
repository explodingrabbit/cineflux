import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { DELETE, PUT } from './[filmId]/route';
import { ddb } from '@/lib/dynamodb/client';
import { getUserSub } from '@/lib/cognito/server';
import { fakeUpvoteTables, upvoteRow } from '@/lib/upvotes.fake';

vi.mock('@/lib/dynamodb/client', () => ({ ddb: { send: vi.fn() }, tableName: (base: string) => `cineflux-${base}` }));
vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));

const mockedSend = vi.mocked(ddb.send) as unknown as ReturnType<typeof vi.fn>;
const mockedGetUserSub = vi.mocked(getUserSub);

let tables: ReturnType<typeof fakeUpvoteTables>;

const useTables = (rows: ReturnType<typeof upvoteRow>[]) => {
	tables = fakeUpvoteTables({ rows });
	mockedSend.mockImplementation(tables.send);
};

const get = () => GET(new NextRequest('http://localhost/api/upvotes'));

const write = (method: 'PUT' | 'DELETE', filmId: string) => (method === 'PUT' ? PUT : DELETE)(
	new NextRequest(`http://localhost/api/upvotes/${filmId}`, { method }),
	{ params: Promise.resolve({ filmId }) }
);

beforeEach(() => {
	mockedSend.mockReset();
	mockedGetUserSub.mockReset().mockResolvedValue('owner');
	useTables([]);
});

describe('GET /api/upvotes', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		expect((await get()).status).toBe(401);
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it('counts everyone\'s upvotes on the caller\'s list, mine for the caller\'s own', async () => {
		useTables([
			upvoteRow('owner', 1, 'owner'),
			upvoteRow('owner', 1, 'friend'),
			upvoteRow('owner', 2, 'friend'),
			upvoteRow('someone-else', 3, 'owner'),
		]);

		const res = await get();

		expect(await res.json()).toEqual({ films: { 1: { count: 2, mine: true }, 2: { count: 1, mine: false } } });
	});

	it('sends no voter ID, owner ID or date, whatever the rows carry', async () => {
		useTables([upvoteRow('owner', 1, 'friend', { note: 'extra', updatedAt: '2026-02-02T00:00:00.000Z' })]);

		const text = await (await get()).text();

		expect(text).not.toMatch(/friend|owner|2026|extra/);
	});
});

describe('PUT and DELETE /api/upvotes/[filmId]', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		expect((await write('PUT', '1')).status).toBe(401);
		expect((await write('DELETE', '1')).status).toBe(401);
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it.each(['0', '-3', '1.5', 'abc', '1e3', ''])('gives 400 for filmId %j', async filmId => {
		expect((await write('PUT', filmId)).status).toBe(400);
		expect(mockedSend).not.toHaveBeenCalled();
	});

	it('upvotes on the caller\'s own list only, returning the film\'s new numbers', async () => {
		useTables([upvoteRow('owner', 694, 'friend')]);

		const res = await write('PUT', '694');

		expect(await res.json()).toEqual({ count: 2, mine: true });
		expect(tables.rows.filter(row => row.voterId === 'owner')).toEqual([
			expect.objectContaining({ ownerId: 'owner', filmId: 694, voterId: 'owner' }),
		]);
	});

	it('takes the caller\'s upvote away, leaving others\'', async () => {
		useTables([upvoteRow('owner', 694, 'owner'), upvoteRow('owner', 694, 'friend')]);

		const res = await write('DELETE', '694');

		expect(await res.json()).toEqual({ count: 1, mine: false });
		expect(tables.rows.map(row => row.voterId)).toEqual(['friend']);
	});

	it('sends only the count and mine', async () => {
		useTables([upvoteRow('owner', 694, 'friend', { extra: 'x' })]);

		expect(Object.keys(await (await write('PUT', '694')).json()).sort()).toEqual(['count', 'mine']);
	});
});
