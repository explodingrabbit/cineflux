import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';
import { getUserSub } from '@/lib/cognito/server';
import { createShare, findShareIdForUser } from '@/lib/watchlist/shares';

vi.mock('@/lib/cognito/server', () => ({ getUserSub: vi.fn() }));
vi.mock('@/lib/watchlist/shares', () => ({ createShare: vi.fn(), findShareIdForUser: vi.fn() }));

const mockedGetUserSub = vi.mocked(getUserSub);
const mockedFind = vi.mocked(findShareIdForUser);
const mockedCreate = vi.mocked(createShare);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const request = (method: 'GET' | 'POST') => new NextRequest('http://localhost/api/watchlist/share', { method });

beforeEach(() => {
	mockedGetUserSub.mockReset().mockResolvedValue('user-1');
	mockedFind.mockReset().mockResolvedValue(null);
	mockedCreate.mockReset().mockResolvedValue(SHARE_ID);
});

describe('GET /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await GET(request('GET'));

		expect(res.status).toBe(401);
		expect(mockedFind).not.toHaveBeenCalled();
	});

	it('returns the existing link', async () => {
		mockedFind.mockResolvedValue(SHARE_ID);

		const res = await GET(request('GET'));

		expect(await res.json()).toEqual({ shareId: SHARE_ID });
		expect(mockedFind).toHaveBeenCalledWith('user-1');
	});

	it('returns null and never creates a link when there isn\'t one', async () => {
		const res = await GET(request('GET'));

		expect(await res.json()).toEqual({ shareId: null });
		expect(mockedCreate).not.toHaveBeenCalled();
	});
});

describe('POST /api/watchlist/share', () => {
	it('returns 401 when signed out', async () => {
		mockedGetUserSub.mockResolvedValue(null);

		const res = await POST(request('POST'));

		expect(res.status).toBe(401);
		expect(mockedCreate).not.toHaveBeenCalled();
	});

	it('returns the existing link rather than creating another', async () => {
		mockedFind.mockResolvedValue(SHARE_ID);

		const res = await POST(request('POST'));

		expect(await res.json()).toEqual({ shareId: SHARE_ID });
		expect(mockedCreate).not.toHaveBeenCalled();
	});

	it('creates a link when there isn\'t one', async () => {
		const res = await POST(request('POST'));

		expect(await res.json()).toEqual({ shareId: SHARE_ID });
		expect(mockedCreate).toHaveBeenCalledWith('user-1');
	});

	it('returns a generic 500 when the write fails', async () => {
		const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
		mockedCreate.mockRejectedValue(new Error('dynamo down'));

		const res = await POST(request('POST'));

		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ status: 'error', error: 'Failed to create share link' });
		logError.mockRestore();
	});
});
