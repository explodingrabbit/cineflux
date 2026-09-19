import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { authFetch } from '../api-fetch';
import { addToWatchlist, getWatchlist, __resetWatchlistForTests, type WatchlistEntry } from './index';
import { syncWatchlistOnSignIn, addToWatchlistRemote, removeFromWatchlistRemote } from './sync';

vi.mock('../api-fetch', () => ({ authFetch: vi.fn() }));

const mockedAuthFetch = vi.mocked(authFetch);

const entry: WatchlistEntry = {
	filmId: 27205,
	title: 'Inception',
	year: 2010,
	posterPath: '/poster.jpg',
	addedAt: '2026-01-01T00:00:00.000Z',
};

const jsonResponse = (body: unknown, ok = true): Response =>
	new Response(JSON.stringify(body), { status: ok ? 200 : 500 });

beforeEach(() => {
	__resetWatchlistForTests();
	window.localStorage.clear();
	mockedAuthFetch.mockReset();
});

afterEach(() => {
	cleanup();
});

describe('syncWatchlistOnSignIn', () => {
	it('posts the current local watchlist', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }));

		await syncWatchlistOnSignIn('token-123');

		expect(mockedAuthFetch).toHaveBeenCalledWith('/api/watchlist/sync', 'token-123', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ entries: [entry] }),
		});
	});

	it('replaces the local watchlist with the response entries on success', async () => {
		const merged = [entry, { ...entry, filmId: 603, title: 'The Matrix' }];
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: merged }));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual(merged);
	});

	it('leaves the local watchlist unchanged on a non-ok response', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ entries: [] }, false));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual([entry]);
	});

	it('leaves the local watchlist unchanged when the response body has no entries array', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockResolvedValue(jsonResponse({ status: 'ok' }));

		await syncWatchlistOnSignIn('token-123');

		expect(getWatchlist()).toEqual([entry]);
	});

	it('fails open when authFetch rejects', async () => {
		addToWatchlist(entry);
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(syncWatchlistOnSignIn('token-123')).resolves.toBeUndefined();
		expect(getWatchlist()).toEqual([entry]);
	});
});

describe('addToWatchlistRemote', () => {
	it('PUTs the entry fields (without filmId) to /api/watchlist/<filmId>', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await addToWatchlistRemote('token-123', entry);

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
			}),
		});
	});

	it('swallows a rejection from authFetch', async () => {
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(addToWatchlistRemote('token-123', entry)).resolves.toBeUndefined();
	});
});

describe('removeFromWatchlistRemote', () => {
	it('DELETEs /api/watchlist/<filmId> with no body', async () => {
		mockedAuthFetch.mockResolvedValue(jsonResponse({}));

		await removeFromWatchlistRemote('token-123', entry.filmId);

		expect(mockedAuthFetch).toHaveBeenCalledWith(`/api/watchlist/${entry.filmId}`, 'token-123', {
			method: 'DELETE',
		});
	});

	it('swallows a rejection from authFetch', async () => {
		mockedAuthFetch.mockRejectedValue(new Error('offline'));

		await expect(removeFromWatchlistRemote('token-123', entry.filmId)).resolves.toBeUndefined();
	});
});
