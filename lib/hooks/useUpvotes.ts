'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '@/lib/api-fetch';
import { onSignOut, useAuth } from '@/lib/cognito/client';
import { createPersistedStore } from '@/lib/createStore';
import type { FilmUpvotes, UpvotesByFilm } from '@/lib/upvotes';
import { useAuthedSWR } from './useAuthedSWR';

export type { FilmUpvotes, UpvotesByFilm };

export const NO_UPVOTES: FilmUpvotes = { count: 0, mine: false };
const NO_FILMS: UpvotesByFilm = {};

const FAILED_SHOWN_MS = 2500;

// Lists remembered, the most recently loaded kept.
const SAVED_LISTS_LIMIT = 20;

// Each list's upvotes as last seen, keyed by share ID, or '' for your own:
// shown on the next visit while the sign-in restores and the counts reload.
type SavedUpvotes = Record<string, UpvotesByFilm>;

const isSavedUpvotes = (value: unknown): value is SavedUpvotes =>
	typeof value === 'object' && value !== null && !Array.isArray(value)
	&& Object.values(value).every(films => typeof films === 'object' && films !== null && !Array.isArray(films));

const savedStore = createPersistedStore<SavedUpvotes>('cineflux:upvotes', { fallback: {}, isValid: isSavedUpvotes });

const saveUpvotes = (listKey: string, films: UpvotesByFilm) => {
	const saved = savedStore.get();
	if (saved[listKey] === films) return;
	// Re-inserted last, so the oldest lists are the first keys and drop first.
	const kept = Object.entries(saved).filter(([key]) => key !== listKey).slice(-(SAVED_LISTS_LIMIT - 1));
	savedStore.set({ ...Object.fromEntries(kept), [listKey]: films });
};

// mine is the signed-in account's own upvotes, so the next person to use
// this browser mustn't see them.
onSignOut(() => savedStore.set({}));

export const __resetSavedUpvotesForTests = savedStore.reset;

// fetched is films as loaded, before any toggle since.
type UpvotesData = { films: UpvotesByFilm; fetched: UpvotesByFilm };

export type UpvotesState = {
	upvotes: UpvotesByFilm;
	// upvotes as last loaded, without this page's toggles since: it changes
	// only on a load.
	loadedUpvotes: UpvotesByFilm;
	// Each does nothing while signed out.
	toggleUpvote: (filmId: number) => Promise<void>;
	// Upvotes the film whether or not the account already has.
	addUpvote: (filmId: number) => Promise<void>;
	// The film whose toggle just failed to save, for a moment.
	failedFilmId: number | null;
};

const listUrl = (shareId: string | undefined) => (shareId ? `/api/shared/${shareId}/upvotes` : '/api/upvotes');

const fetchUpvotes = async ([, shareId]: readonly [string, string | undefined], accessToken: string | undefined): Promise<UpvotesData> => {
	const res = await authFetch(listUrl(shareId), accessToken);
	if (!res.ok) throw new Error(`Failed to load upvotes: ${res.status}`);
	const { films }: { films: UpvotesByFilm } = await res.json();
	return { films, fetched: films };
};

// Leaves every other film's object as it was, so only the changed film's
// card re-renders.
const withFilm = (films: UpvotesByFilm, filmId: number, film: FilmUpvotes): UpvotesByFilm => {
	const next = { ...films };
	if (film.count > 0) next[filmId] = film;
	else delete next[filmId];
	return next;
};

/**
 * Upvotes on the signed-in user's own list, or with a share ID on that
 * shared list. Loaded with the page, never polled, and shown from the
 * browser's last copy until then. Your
 * own list is only fetched once you're signed in; a shared list's counts are
 * fetched for everyone. A change of account refetches, so `mine` follows it.
 *
 * toggleUpvote and addUpvote change the film's numbers at once, then take
 * the server's; on failure they put them back and set failedFilmId for a
 * moment. A change to a film whose last change is still being saved is
 * ignored.
 */
export function useUpvotes(shareId?: string): UpvotesState {
	const auth = useAuth();
	const accessToken = auth.isAuthenticated ? auth.user?.access_token : undefined;
	// A shared list's counts load signed out too, but not while a stored
	// sign-in is restoring, or they'd load without the visitor's own upvotes
	// and then again with them.
	const key = (shareId && !auth.isRestoring) || accessToken ? (['upvotes', shareId] as const) : null;
	const { data, mutate } = useAuthedSWR(key, fetchUpvotes, {
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
		shouldRetryOnError: false,
	});
	const listKey = shareId ?? '';
	const saved = savedStore.useValue()[listKey];
	// Until this visit's load arrives, and while a renewed sign-in reloads
	// them, the counts last seen stand in rather than none.
	const films = data?.films ?? saved ?? NO_FILMS;
	const loadedUpvotes = data?.fetched ?? saved ?? NO_FILMS;

	useEffect(() => {
		if (data) saveUpvotes(listKey, data.films);
	}, [data, listKey]);

	const [failedFilmId, setFailedFilmId] = useState<number | null>(null);
	const failedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(failedTimer.current), []);

	const pending = useRef(new Set<number>());
	// Read by saveUpvote, so it keeps its identity while the numbers change.
	const latest = useRef({ films, loadedUpvotes, accessToken });
	latest.current = { films, loadedUpvotes, accessToken };

	const saveUpvote = useCallback(async (filmId: number, mine: (before: FilmUpvotes) => boolean) => {
		const { films: current, accessToken: token } = latest.current;
		if (!token || pending.current.has(filmId)) return;
		pending.current.add(filmId);

		const before = current[filmId] ?? NO_UPVOTES;
		const isMine = mine(before);
		// A load already under way when this mutates is dropped, so it can't
		// put back the film's numbers from before.
		const setFilm = (film: FilmUpvotes) => mutate(
			previous => ({
				films: withFilm(previous?.films ?? latest.current.films, filmId, film),
				fetched: previous?.fetched ?? latest.current.loadedUpvotes,
			}),
			{ revalidate: false }
		);
		let optimisticCount = before.count;
		if (isMine && !before.mine) optimisticCount += 1;
		if (!isMine && before.mine) optimisticCount -= 1;
		setFilm({ count: optimisticCount, mine: isMine });

		try {
			const res = await authFetch(`${listUrl(shareId)}/${filmId}`, token, { method: isMine ? 'PUT' : 'DELETE' });
			if (!res.ok) throw new Error(`Failed to save upvote: ${res.status}`);
			const { count, mine: savedMine }: FilmUpvotes = await res.json();
			await setFilm({ count, mine: savedMine });
		} catch {
			await setFilm(before);
			setFailedFilmId(filmId);
			clearTimeout(failedTimer.current);
			failedTimer.current = setTimeout(() => setFailedFilmId(null), FAILED_SHOWN_MS);
		} finally {
			pending.current.delete(filmId);
		}
	}, [mutate, shareId]);

	const toggleUpvote = useCallback((filmId: number) => saveUpvote(filmId, before => !before.mine), [saveUpvote]);

	// Used just after signing in, when the list's load for the new account
	// was dropped by the save: loaded again afterwards for the other films.
	const addUpvote = useCallback(async (filmId: number) => {
		await saveUpvote(filmId, () => true);
		await mutate();
	}, [saveUpvote, mutate]);

	return useMemo(
		() => ({ upvotes: films, loadedUpvotes, toggleUpvote, addUpvote, failedFilmId }),
		[films, loadedUpvotes, toggleUpvote, addUpvote, failedFilmId]
	);
}
