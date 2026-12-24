import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE, GET, PATCH, POST } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { deleteOthersUpvotes } from '@/lib/upvotes';
import { createShare, deleteShares, findShareForUser, renameShares } from '@/lib/watchlist/shares';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/upvotes', () => ({ deleteOthersUpvotes: vi.fn() }));
vi.mock('@/lib/watchlist/shares', () => ({
	createShare: vi.fn(),
	deleteShares: vi.fn(),
	findShareForUser: vi.fn(),
	renameShares: vi.fn(),
}));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedFind = vi.mocked(findShareForUser);
const mockedCreate = vi.mocked(createShare);
const mockedRename = vi.mocked(renameShares);
const mockedDelete = vi.mocked(deleteShares);
const mockedDeleteOthersUpvotes = vi.mocked(deleteOthersUpvotes);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const request = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown) => new NextRequest('http://localhost/api/watchlist/share', {
	method,
	...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const silenceErrors = () => vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
	mockedGetUserSub.mockReset().mockResolvedValue('user-1');
	mockedFind.mockReset().mockResolvedValue(null);
	mockedCreate.mockReset().mockResolvedValue(SHARE_ID);
	mockedRename.mockReset().mockResolvedValue(1);
	mockedDelete.mockReset().mockResolvedValue(undefined);
	mockedDeleteOthersUpvotes.mockReset().mockResolvedValue(undefined);
});

describe('GET /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await GET(request('GET'));

		expect(res.status).toBe(401);
		expect(mockedFind).not.toHaveBeenCalled();
	});

	it('returns the existing link with its name', async () => {
		mockedFind.mockResolvedValue({ shareId: SHARE_ID, name: 'Sam’s watchlist' });

		const res = await GET(request('GET'));

		expect(await res.json()).toEqual({ shareId: SHARE_ID, name: 'Sam’s watchlist' });
		expect(mockedFind).toHaveBeenCalledWith('user-1');
	});

	it('returns nulls and never creates a link when there isn\'t one', async () => {
		const res = await GET(request('GET'));

		expect(await res.json()).toEqual({ shareId: null, name: null });
		expect(mockedCreate).not.toHaveBeenCalled();
	});
});

describe('POST /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await POST(request('POST', { name: 'Sam’s watchlist' }));

		expect(res.status).toBe(401);
		expect(mockedCreate).not.toHaveBeenCalled();
	});

	it('returns the existing link without changing its name', async () => {
		mockedFind.mockResolvedValue({ shareId: SHARE_ID, name: 'Old name' });

		const res = await POST(request('POST', { name: 'New name' }));

		expect(await res.json()).toEqual({ shareId: SHARE_ID, name: 'Old name' });
		expect(mockedCreate).not.toHaveBeenCalled();
		expect(mockedRename).not.toHaveBeenCalled();
	});

	it('creates a link with the cleaned name when there isn\'t one', async () => {
		const res = await POST(request('POST', { name: '  Sam’s   watchlist ' }));

		expect(await res.json()).toEqual({ shareId: SHARE_ID, name: 'Sam’s watchlist' });
		expect(mockedCreate).toHaveBeenCalledWith('user-1', 'Sam’s watchlist');
	});

	it('creates a link with no name from an empty name or no body', async () => {
		const res = await POST(request('POST', { name: '   ' }));
		await POST(request('POST'));

		expect(await res.json()).toEqual({ shareId: SHARE_ID, name: null });
		expect(mockedCreate.mock.calls).toEqual([['user-1', ''], ['user-1', '']]);
	});

	it('rejects a name over 40 characters', async () => {
		const res = await POST(request('POST', { name: 'a'.repeat(41) }));

		expect(res.status).toBe(400);
		expect(mockedCreate).not.toHaveBeenCalled();
	});

	it('returns a generic 500 when the write fails', async () => {
		const logError = silenceErrors();
		mockedCreate.mockRejectedValue(new Error('dynamo down'));

		const res = await POST(request('POST', { name: '' }));

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'Failed to create share link' });
		logError.mockRestore();
	});
});

describe('PATCH /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await PATCH(request('PATCH', { name: 'x' }));

		expect(res.status).toBe(401);
		expect(mockedRename).not.toHaveBeenCalled();
	});

	it('renames the user\'s links with the cleaned name', async () => {
		const res = await PATCH(request('PATCH', { name: ' Film\u0000 night ' }));

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ name: 'Film night' });
		expect(mockedRename).toHaveBeenCalledWith('user-1', 'Film night');
	});

	it('passes an empty name on, to remove it', async () => {
		const res = await PATCH(request('PATCH', { name: ' ' }));

		expect(await res.json()).toEqual({ name: null });
		expect(mockedRename).toHaveBeenCalledWith('user-1', '');
	});

	it('gives 404 when the user has no link', async () => {
		mockedRename.mockResolvedValue(0);

		const res = await PATCH(request('PATCH', { name: 'x' }));

		expect(res.status).toBe(404);
	});

	it('rejects a missing or overlong name', async () => {
		expect((await PATCH(request('PATCH'))).status).toBe(400);
		expect((await PATCH(request('PATCH', { name: 'a'.repeat(41) }))).status).toBe(400);
		expect(mockedRename).not.toHaveBeenCalled();
	});
});

describe('DELETE /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await DELETE(request('DELETE'));

		expect(res.status).toBe(401);
		expect(mockedDelete).not.toHaveBeenCalled();
	});

	it('deletes the user\'s links and gives 204', async () => {
		const res = await DELETE(request('DELETE'));

		expect(res.status).toBe(204);
		expect(mockedDelete).toHaveBeenCalledWith('user-1');
	});

	it('gives 500 when a delete fails', async () => {
		const logError = silenceErrors();
		mockedDelete.mockRejectedValue(new Error('dynamo down'));

		const res = await DELETE(request('DELETE'));

		expect(res.status).toBe(500);
		expect(mockedDeleteOthersUpvotes).not.toHaveBeenCalled();
		logError.mockRestore();
	});

	it('clears other accounts\' upvotes from the user\'s list once the links are gone', async () => {
		await DELETE(request('DELETE'));

		expect(mockedDeleteOthersUpvotes).toHaveBeenCalledWith('user-1');
		expect(mockedDelete.mock.invocationCallOrder[0]).toBeLessThan(mockedDeleteOthersUpvotes.mock.invocationCallOrder[0]);
	});

	it('still reports sharing stopped, and logs it, when clearing upvotes fails', async () => {
		const logError = silenceErrors();
		mockedDeleteOthersUpvotes.mockRejectedValue(new Error('dynamo down'));

		const res = await DELETE(request('DELETE'));

		expect(res.status).toBe(204);
		expect(logError).toHaveBeenCalled();
		logError.mockRestore();
	});
});
