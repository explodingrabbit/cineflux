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
	// Signed in, so toggleUpvote does something.
	canUpvote: boolean;
	toggleUpvote: (filmId: number) => Promise<void>;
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
 * toggleUpvote changes the film's numbers at once, then takes the server's;
 * on failure it puts them back and sets failedFilmId for a moment. A toggle
 * on a film whose last toggle is still being saved is ignored.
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
	// Read by toggleUpvote, so it keeps its identity while the numbers change.
	const latest = useRef({ films, loadedUpvotes, accessToken });
	latest.current = { films, loadedUpvotes, accessToken };

	const toggleUpvote = useCallback(async (filmId: number) => {
		const { films: current, accessToken: token } = latest.current;
		if (!token || pending.current.has(filmId)) return;
		pending.current.add(filmId);

		const before = current[filmId] ?? NO_UPVOTES;
		const setFilm = (film: FilmUpvotes) => mutate(
			previous => ({
				films: withFilm(previous?.films ?? latest.current.films, filmId, film),
				fetched: previous?.fetched ?? latest.current.loadedUpvotes,
			}),
			{ revalidate: false }
		);
		setFilm({ count: before.count + (before.mine ? -1 : 1), mine: !before.mine });

		try {
			const res = await authFetch(`${listUrl(shareId)}/${filmId}`, token, { method: before.mine ? 'DELETE' : 'PUT' });
			if (!res.ok) throw new Error(`Failed to save upvote: ${res.status}`);
			const { count, mine }: FilmUpvotes = await res.json();
			await setFilm({ count, mine });
		} catch {
			await setFilm(before);
			setFailedFilmId(filmId);
			clearTimeout(failedTimer.current);
			failedTimer.current = setTimeout(() => setFailedFilmId(null), FAILED_SHOWN_MS);
		} finally {
			pending.current.delete(filmId);
		}
	}, [mutate, shareId]);

	const canUpvote = !!accessToken;
	return useMemo(
		() => ({ upvotes: films, loadedUpvotes, canUpvote, toggleUpvote, failedFilmId }),
		[films, loadedUpvotes, canUpvote, toggleUpvote, failedFilmId]
	);
}
