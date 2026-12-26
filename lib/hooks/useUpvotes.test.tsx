import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { __resetSavedUpvotesForTests, useUpvotes } from './useUpvotes';

const auth = vi.hoisted(() => ({
	isAuthenticated: false,
	isLoading: false,
	isRestoring: false,
	user: null as { access_token: string } | null,
}));

const signOutListeners = vi.hoisted(() => [] as (() => void)[]);

vi.mock('@/lib/cognito/client', () => ({
	useAuth: () => auth,
	onSignOut: (listener: () => void) => signOutListeners.push(listener),
}));

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let fetchMock: ReturnType<typeof vi.fn>;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({
	url: String(url),
	method: (init as RequestInit | undefined)?.method ?? 'GET',
	authorization: new Headers((init as RequestInit | undefined)?.headers).get('Authorization'),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

const signIn = (token = 'token-1') => {
	auth.isAuthenticated = true;
	auth.user = { access_token: token };
};

const signOut = () => {
	auth.isAuthenticated = false;
	auth.isRestoring = false;
	auth.user = null;
};

// A response held until its resolve is called.
const deferred = () => {
	let resolve!: (res: Response) => void;
	const promise = new Promise<Response>(r => {
		resolve = r;
	});
	return { promise, resolve };
};

beforeEach(() => {
	signOut();
	window.localStorage.clear();
	__resetSavedUpvotesForTests();
	fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		if ((init?.method ?? 'GET') === 'GET') return json({ films: { 1: { count: 2, mine: false } } });
		return json({ count: 3, mine: true });
	});
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('useUpvotes', () => {
	it('fetches nothing for your own list while signed out', async () => {
		const { result } = renderHook(() => useUpvotes(), { wrapper });

		await act(async () => {});
		expect(fetchMock).not.toHaveBeenCalled();
		expect(result.current.upvotes).toEqual({});
	});

	it('fetches your own list once signed in', async () => {
		signIn();
		const { result } = renderHook(() => useUpvotes(), { wrapper });

		await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));
		expect(calls()).toEqual([{ url: '/api/upvotes', method: 'GET', authorization: 'Bearer token-1' }]);
	});

	it('fetches a shared list\'s counts while signed out, saving no upvote', async () => {
		const { result } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });

		await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));
		expect(calls()).toEqual([{ url: `/api/shared/${SHARE_ID}/upvotes`, method: 'GET', authorization: null }]);

		await act(() => result.current.toggleUpvote(1));
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('refetches when you sign in or out', async () => {
		const { rerender } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

		signIn();
		rerender();
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
		expect(calls()[1].authorization).toBe('Bearer token-1');

		signOut();
		rerender();
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
		expect(calls()[2].authorization).toBeNull();
	});

	it('holds a shared list\'s load while a stored sign-in restores, then loads it signed in', async () => {
		auth.isRestoring = true;
		auth.user = { access_token: 'expired-token' };
		const { result, rerender } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });

		await act(async () => {});
		expect(fetchMock).not.toHaveBeenCalled();

		auth.isRestoring = false;
		signIn('token-2');
		rerender();
		await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));
		expect(calls()).toEqual([{ url: `/api/shared/${SHARE_ID}/upvotes`, method: 'GET', authorization: 'Bearer token-2' }]);
	});

	it('changes the numbers at once, then takes the server\'s', async () => {
		signIn();
		const put = deferred();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: { 1: { count: 2, mine: false } } });
			return put.promise;
		});
		const { result } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });
		await waitFor(() => expect(result.current.upvotes[1]).toEqual({ count: 2, mine: false }));

		let toggled!: Promise<void>;
		act(() => {
			toggled = result.current.toggleUpvote(1);
		});
		await waitFor(() => expect(result.current.upvotes[1]).toEqual({ count: 3, mine: true }));
		expect(calls()[1]).toEqual({ url: `/api/shared/${SHARE_ID}/upvotes/1`, method: 'PUT', authorization: 'Bearer token-1' });

		await act(async () => {
			put.resolve(json({ count: 5, mine: true }));
			await toggled;
		});
		expect(result.current.upvotes[1]).toEqual({ count: 5, mine: true });
		expect(result.current.loadedUpvotes[1]).toEqual({ count: 2, mine: false });
	});

	it('adds an upvote with PUT, even where the visitor had none showing, keeping one the account already had', async () => {
		signIn();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: { 1: { count: 2, mine: true } } });
			return json({ count: 2, mine: true });
		});
		const { result } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });
		await waitFor(() => expect(result.current.upvotes[1]).toEqual({ count: 2, mine: true }));

		await act(() => result.current.addUpvote(1));

		expect(calls().filter(call => call.method !== 'GET')).toEqual([
			{ url: `/api/shared/${SHARE_ID}/upvotes/1`, method: 'PUT', authorization: 'Bearer token-1' },
		]);
		expect(result.current.upvotes[1]).toEqual({ count: 2, mine: true });
	});

	it('keeps an upvote added just after signing in when the sign-in\'s older load returns after it', async () => {
		const staleLoad = deferred();
		const put = deferred();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			const method = init?.method ?? 'GET';
			const authorization = new Headers(init?.headers).get('Authorization');
			if (method === 'PUT') return put.promise;
			if (!authorization) return json({ films: { 2: { count: 4, mine: false } } });
			if (calls().filter(call => call.authorization).length === 1) return staleLoad.promise;
			return json({ films: { 1: { count: 1, mine: true }, 2: { count: 5, mine: false } } });
		});
		const { result, rerender } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });
		await waitFor(() => expect(result.current.upvotes[2]).toEqual({ count: 4, mine: false }));

		signIn();
		rerender();
		await waitFor(() => expect(calls().some(call => call.authorization === 'Bearer token-1')).toBe(true));

		let added!: Promise<void>;
		act(() => {
			added = result.current.addUpvote(1);
		});
		await act(async () => {
			staleLoad.resolve(json({ films: { 2: { count: 4, mine: false } } }));
		});
		expect(result.current.upvotes[1]).toEqual({ count: 1, mine: true });

		await act(async () => {
			put.resolve(json({ count: 1, mine: true }));
			await added;
		});
		// Loaded again once saved, for the other films' numbers.
		await waitFor(() => expect(result.current.upvotes[2]).toEqual({ count: 5, mine: false }));
		expect(result.current.upvotes[1]).toEqual({ count: 1, mine: true });
	});

	it('takes an upvote away with DELETE, dropping a film left with none', async () => {
		signIn();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: { 4: { count: 1, mine: true } } });
			return json({ count: 0, mine: false });
		});
		const { result } = renderHook(() => useUpvotes(), { wrapper });
		await waitFor(() => expect(result.current.upvotes[4]).toBeDefined());

		await act(() => result.current.toggleUpvote(4));

		expect(calls()[1]).toMatchObject({ url: '/api/upvotes/4', method: 'DELETE' });
		expect(result.current.upvotes).toEqual({});
	});

	it('leaves other films\' numbers as the same objects', async () => {
		signIn();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: { 1: { count: 2, mine: false }, 2: { count: 1, mine: false } } });
			return json({ count: 3, mine: true });
		});
		const { result } = renderHook(() => useUpvotes(), { wrapper });
		await waitFor(() => expect(result.current.upvotes[2]).toBeDefined());
		const film2 = result.current.upvotes[2];

		await act(() => result.current.toggleUpvote(1));

		expect(result.current.upvotes[2]).toBe(film2);
	});

	it('rolls the film back and flags it for a moment when saving fails, without retrying', async () => {
		signIn();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: { 1: { count: 2, mine: false } } });
			return json({ error: 'nope' }, 500);
		});
		const { result } = renderHook(() => useUpvotes(), { wrapper });
		await waitFor(() => expect(result.current.upvotes[1]).toBeDefined());

		vi.useFakeTimers();
		await act(() => result.current.toggleUpvote(1));

		expect(result.current.upvotes[1]).toEqual({ count: 2, mine: false });
		expect(result.current.failedFilmId).toBe(1);
		expect(calls().filter(call => call.method !== 'GET')).toHaveLength(1);

		act(() => {
			vi.advanceTimersByTime(3000);
		});
		expect(result.current.failedFilmId).toBeNull();
	});

	it('ignores a second toggle on a film while the first is being saved', async () => {
		signIn();
		const put = deferred();
		fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if ((init?.method ?? 'GET') === 'GET') return json({ films: {} });
			return put.promise;
		});
		const { result } = renderHook(() => useUpvotes(), { wrapper });
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

		let first!: Promise<void>;
		act(() => {
			first = result.current.toggleUpvote(7);
		});
		await act(() => result.current.toggleUpvote(7));
		expect(result.current.upvotes[7]).toEqual({ count: 1, mine: true });

		await act(async () => {
			put.resolve(json({ count: 1, mine: true }));
			await first;
		});
		expect(calls().filter(call => call.method !== 'GET')).toHaveLength(1);
	});

	it('keeps toggleUpvote\'s identity as the numbers change', async () => {
		signIn();
		const { result } = renderHook(() => useUpvotes(), { wrapper });
		const { toggleUpvote } = result.current;
		await waitFor(() => expect(result.current.upvotes[1]).toBeDefined());

		await act(() => result.current.toggleUpvote(1));

		expect(result.current.toggleUpvote).toBe(toggleUpvote);
	});

	describe('the last copy', () => {
		const saved = () => JSON.parse(window.localStorage.getItem('cineflux:upvotes') ?? '{}');

		it('shows a list\'s upvotes as last seen until they load, then the server\'s', async () => {
			window.localStorage.setItem('cineflux:upvotes', JSON.stringify({ [SHARE_ID]: { 1: { count: 5, mine: true } } }));
			const response = deferred();
			fetchMock.mockReturnValueOnce(response.promise);

			const { result } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });
			await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 5, mine: true } }));
			expect(result.current.loadedUpvotes).toEqual({ 1: { count: 5, mine: true } });

			await act(async () => response.resolve(json({ films: { 1: { count: 2, mine: false } } })));
			expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } });
			expect(saved()).toEqual({ [SHARE_ID]: { 1: { count: 2, mine: false } } });
		});

		it('keeps each list apart, your own under its own key', async () => {
			window.localStorage.setItem('cineflux:upvotes', JSON.stringify({ [SHARE_ID]: { 9: { count: 1, mine: false } } }));
			signIn();
			const { result } = renderHook(() => useUpvotes(), { wrapper });

			await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));
			expect(saved()).toEqual({ [SHARE_ID]: { 9: { count: 1, mine: false } }, '': { 1: { count: 2, mine: false } } });
		});

		it('keeps showing the counts while a renewed sign-in reloads them', async () => {
			signIn('token-1');
			const { result, rerender } = renderHook(() => useUpvotes(), { wrapper });
			await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));

			const response = deferred();
			fetchMock.mockReturnValueOnce(response.promise);
			signIn('token-2');
			rerender();
			await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
			expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } });

			await act(async () => response.resolve(json({ films: { 1: { count: 3, mine: true } } })));
			expect(result.current.upvotes).toEqual({ 1: { count: 3, mine: true } });
		});

		it('keeps the 20 lists loaded most recently', async () => {
			const older = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`list-${i}`, {}]));
			window.localStorage.setItem('cineflux:upvotes', JSON.stringify(older));
			const { result } = renderHook(() => useUpvotes(SHARE_ID), { wrapper });

			await waitFor(() => expect(result.current.upvotes).toEqual({ 1: { count: 2, mine: false } }));
			expect(Object.keys(saved())).toEqual([...Object.keys(older).slice(1), SHARE_ID]);
		});

		it('forgets every list on sign-out', async () => {
			renderHook(() => useUpvotes(SHARE_ID), { wrapper });
			await waitFor(() => expect(saved()).toEqual({ [SHARE_ID]: { 1: { count: 2, mine: false } } }));

			act(() => signOutListeners.forEach(listener => listener()));
			expect(saved()).toEqual({});
		});
	});
});
