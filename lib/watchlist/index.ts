'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { FilmTone } from '@/lib/tone';
import type { WatchlistProvider } from './providers';
import { EMPTY_MOOD_FILTER, type MoodFilter } from './mood';

// Each filter domain (mood/genre/provider) lives in its own file now that
// this one had grown to cover four unrelated concerns at once — re-exported
// here so every existing '@/lib/watchlist' import keeps working unchanged.
export * from './mood';
export * from './genre';
export * from './providers';

// English "or"-list join for the genre/provider summary pills — "Horror",
// "Horror or Comedy", "Horror, Comedy or Sci-fi". Hand-rolled rather than
// Intl.ListFormat(locale, {type:'disjunction'}): CLDR's English disjunction
// pattern inserts an Oxford comma before the last item, which isn't the
// wording wanted here.
export const joinWithOr = (items: string[]): string => {
	if (items.length <= 1) return items[0] ?? '';
	return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
};

// Substring match on title or year, case-insensitive. Vacuously true for an
// empty/whitespace query so an idle search box never hides anything.
export const matchesSearchQuery = (entry: WatchlistEntry, query: string): boolean => {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return entry.title.toLowerCase().includes(needle) || String(entry.year ?? '').includes(needle);
};

export type QueueSortMode = 'best' | 'added' | 'title' | 'yearDesc' | 'yearAsc' | 'runtimeDesc' | 'runtimeAsc';

export const QUEUE_SORT_OPTIONS: Array<{ id: QueueSortMode; label: string }> = [
	{ id: 'best', label: 'Best match' },
	{ id: 'added', label: 'Recently added' },
	{ id: 'title', label: 'Title A–Z' },
	{ id: 'yearDesc', label: 'Year, newest' },
	{ id: 'yearAsc', label: 'Year, oldest' },
	{ id: 'runtimeDesc', label: 'Runtime, longest' },
	{ id: 'runtimeAsc', label: 'Runtime, shortest' },
];

// Ignores a leading "The " so it alphabetizes by the meaningful word, same
// convention video/library catalogs conventionally use.
const titleSortKey = (entry: WatchlistEntry): string => entry.title.replace(/^The /i, '');
const compareByTitle = (a: WatchlistEntry, b: WatchlistEntry): number => titleSortKey(a).localeCompare(titleSortKey(b));

// Only called once "Best match" isn't picked — that mode instead reuses the
// existing mood/genre-strength ordering directly (see WatchlistPanel.tsx).
export const compareByQueueSort = (mode: Exclude<QueueSortMode, 'best'>) => (a: WatchlistEntry, b: WatchlistEntry): number => {
	switch (mode) {
		case 'added': return b.addedAt.localeCompare(a.addedAt);
		case 'title': return compareByTitle(a, b);
		case 'yearDesc': return (b.year ?? -Infinity) - (a.year ?? -Infinity) || compareByTitle(a, b);
		case 'yearAsc': return (a.year ?? Infinity) - (b.year ?? Infinity) || compareByTitle(a, b);
		case 'runtimeDesc': return (b.runtime ?? -Infinity) - (a.runtime ?? -Infinity) || compareByTitle(a, b);
		case 'runtimeAsc': return (a.runtime ?? Infinity) - (b.runtime ?? Infinity) || compareByTitle(a, b);
		default: {
			// Compile-time guard against a future QueueSortMode value landing
			// here unhandled — this project's tsconfig doesn't set
			// noImplicitReturns, so without this a missing case would
			// silently return undefined and break .sort() at runtime instead
			// of failing to compile.
			const _exhaustive: never = mode;
			return _exhaustive;
		}
	}
};

// How long ago a film was added, for the "Recently added" sort's per-row
// label. now is a parameter (not just `new Date()` inline) so it's testable
// deterministically.
// No "Added" prefix — the caller (the "Recently added" sort) already says
// what this date means, and repeating it on every row costs width a mobile
// row can't spare.
export const formatRelativeAddedAt = (addedAt: string, now: Date = new Date()): string => {
	const days = Math.floor((now.getTime() - new Date(addedAt).getTime()) / 86400000);
	if (days <= 0) return 'Today';
	if (days === 1) return 'Yesterday';
	if (days < 7) return `${days}d ago`;
	if (days < 60) return `${Math.round(days / 7)}wk ago`;
	return `${Math.round(days / 30)}mo ago`;
};

// "2h 15m" / "45m" — shared by the film page's own runtime display and the
// watchlist panel's per-row label when sorted by runtime.
export const formatRuntime = (minutes: number): string => {
	const hours = Math.floor(minutes / 60);
	const mins = minutes % 60;
	return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
};

export type WatchlistEntry = {
	filmId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	addedAt: string;
	// Absent/undefined means unwatched. A timestamp rather than a boolean so
	// it carries state and date in one field, leaving room for a watched date
	// or sorting later without another migration.
	watchedAt?: string;
	// Set once, the first time a film is added to a watchlist — never
	// recomputed after that, even across re-adds or watched-status toggles.
	tone?: FilmTone;
	// Genre names as returned by TMDB when the film was added (or later
	// backfilled) — plain display strings, not ids, matching how
	// matchedMoodTags already deals in display strings rather than raw keys.
	genres?: string[];
	// Minutes, as returned by TMDB when the film was added (or later
	// backfilled) — same provenance/backfill convention as genres above.
	runtime?: number;
	// Where this film can be watched, as of providersFetchedAt/providersRegion
	// — unlike genres/runtime (fetched once and never touched again),
	// providers get periodically refreshed in the background (see sync.ts)
	// since licensing deals and regional catalogues shift over time.
	providers?: WatchlistProvider[];
	providersRegion?: string;
	providersFetchedAt?: string;
	// Otherwise deliberately open: sync/merge/db round-trip whatever
	// attributes an entry actually carries (e.g. a future field a newer
	// client attaches) rather than only the fields this version of the app
	// knows about, so this type shouldn't pretend those attributes don't
	// exist.
	[key: string]: unknown;
};

const STORAGE_KEY = 'cineflux:watchlist';

const readWatchlist = (): WatchlistEntry[] => {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

const writeWatchlist = (entries: WatchlistEntry[]) => {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
	} catch {
		// private mode / quota exceeded — degrade to non-persistent list
	}
};

// Module-level singleton store, shared by every useWatchlist() call site —
// the film detail sidebar button and the header panel are never in a
// descendant relationship, so a mutation from one must be visible to the
// other without either of them re-reading localStorage on a timer.
let store: WatchlistEntry[] = [];
let hydrated = false;
const listeners = new Set<() => void>();

const ensureHydrated = () => {
	if (hydrated || typeof window === 'undefined') return;
	store = readWatchlist();
	hydrated = true;
};

const subscribe = (listener: () => void) => {
	ensureHydrated();
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const getSnapshot = () => {
	ensureHydrated();
	return store;
};

const EMPTY_WATCHLIST: WatchlistEntry[] = [];
const getServerSnapshot = (): WatchlistEntry[] => EMPTY_WATCHLIST;

const setStore = (updater: (prev: WatchlistEntry[]) => WatchlistEntry[]) => {
	store = updater(store);
	writeWatchlist(store);
	listeners.forEach(listener => listener());
};

// Test-only escape hatch: the module-level singleton above (`store`,
// `hydrated`) is what lets every useWatchlist() call site share state, but
// that same singleton would otherwise leak between test cases. Not used by
// application code.
export const __resetWatchlistForTests = () => {
	store = [];
	hydrated = false;
	listeners.clear();
};

export const getWatchlist = (): WatchlistEntry[] => getSnapshot();

export const isInWatchlist = (filmId: number): boolean =>
	getSnapshot().some(entry => entry.filmId === filmId);

export const isWatched = (filmId: number): boolean =>
	Boolean(getSnapshot().find(entry => entry.filmId === filmId)?.watchedAt);

export const addToWatchlist = (entry: WatchlistEntry): void => {
	setStore(prev => (prev.some(e => e.filmId === entry.filmId) ? prev : [...prev, entry]));
};

export const removeFromWatchlist = (filmId: number): void => {
	setStore(prev => prev.filter(e => e.filmId !== filmId));
};

// Both return the updated entry (or null when filmId isn't on the
// watchlist) so callers that also need to push the change to the remote
// store (see sync.ts) don't have to re-derive it from the store themselves.
export const markWatched = (filmId: number): WatchlistEntry | null => {
	const current = getSnapshot().find(e => e.filmId === filmId);
	if (!current) return null;

	const updated: WatchlistEntry = { ...current, watchedAt: new Date().toISOString() };
	setStore(prev => prev.map(e => (e.filmId === filmId ? updated : e)));
	return updated;
};

export const markUnwatched = (filmId: number): WatchlistEntry | null => {
	const current = getSnapshot().find(e => e.filmId === filmId);
	if (!current) return null;

	const updated: WatchlistEntry = { ...current };
	delete updated.watchedAt;
	setStore(prev => prev.map(e => (e.filmId === filmId ? updated : e)));
	return updated;
};

// Overwrites the whole local list — used to adopt the server's merged
// result after a sign-in sync, once DynamoDB becomes the source of truth.
export const replaceWatchlist = (entries: WatchlistEntry[]): void => {
	setStore(() => entries);
};

// Wipes the local watchlist entirely — called on sign-out so this account's
// list can't get merged into whichever different account signs in next on
// the same browser (syncWatchlistOnSignIn uploads whatever's still in local
// storage as part of its own sign-in sync).
export const clearWatchlist = (): void => {
	setStore(() => []);
};

// Applies a tone score computed server-side back onto the local copy — the
// immediate round trip for a fresh add, ahead of the next sign-in sync that
// would otherwise be the only way it reaches localStorage. A no-op if the
// film isn't (or is no longer) on the local watchlist.
export const setFilmTone = (filmId: number, tone: FilmTone): void => {
	setStore(prev => prev.map(e => (e.filmId === filmId ? { ...e, tone } : e)));
};

// Mirrors setFilmTone above — immediate local adoption of a server-backfilled
// genres array, ahead of the next sign-in sync.
export const setFilmGenres = (filmId: number, genres: string[]): void => {
	setStore(prev => prev.map(e => (e.filmId === filmId ? { ...e, genres } : e)));
};

// Mirrors setFilmGenres above — immediate local adoption of a server-
// backfilled runtime, ahead of the next sign-in sync.
export const setFilmRuntime = (filmId: number, runtime: number): void => {
	setStore(prev => prev.map(e => (e.filmId === filmId ? { ...e, runtime } : e)));
};

// Adopts a freshly (re)fetched provider snapshot — called both right after
// adding a film (see app/film/[id]/layout.tsx) and by the background
// refresh in sync.ts. A no-op if the film isn't (or is no longer) on the
// local watchlist.
export const setFilmProviders = (
	filmId: number,
	providers: WatchlistProvider[],
	region: string,
	fetchedAt: string
): void => {
	setStore(prev => prev.map(e => (
		e.filmId === filmId ? { ...e, providers, providersRegion: region, providersFetchedAt: fetchedAt } : e
	)));
};

export const useWatchlist = () => {
	const watchlist = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const add = useCallback((entry: WatchlistEntry) => addToWatchlist(entry), []);
	const remove = useCallback((filmId: number) => removeFromWatchlist(filmId), []);
	const isSaved = useCallback((filmId: number) => watchlist.some(e => e.filmId === filmId), [watchlist]);
	const isEntryWatched = useCallback(
		(filmId: number) => Boolean(watchlist.find(e => e.filmId === filmId)?.watchedAt),
		[watchlist]
	);
	const watch = useCallback((filmId: number) => markWatched(filmId), []);
	const unwatch = useCallback((filmId: number) => markUnwatched(filmId), []);

	return {
		watchlist,
		addToWatchlist: add,
		removeFromWatchlist: remove,
		isInWatchlist: isSaved,
		isWatched: isEntryWatched,
		markWatched: watch,
		markUnwatched: unwatch,
	};
};

// Shared across every reader — the landing page's mood filter bar and the
// Watchlist dialog's own filters sheet pick from the same selection rather
// than each holding an independent copy (see plans/watchlist-landing-mood-
// filter.md). Same module-level useSyncExternalStore pattern as the
// watchlist store above, just for a much smaller piece of state.
let moodFilterStore: MoodFilter = EMPTY_MOOD_FILTER;
const moodFilterListeners = new Set<() => void>();

export const setWatchlistMoodFilter = (
	updater: MoodFilter | ((prev: MoodFilter) => MoodFilter)
): void => {
	moodFilterStore = typeof updater === 'function' ? (updater as (prev: MoodFilter) => MoodFilter)(moodFilterStore) : updater;
	moodFilterListeners.forEach(listener => listener());
};

// Test-only escape hatch, same purpose as __resetWatchlistForTests above.
export const __resetWatchlistMoodFilterForTests = (): void => {
	moodFilterStore = EMPTY_MOOD_FILTER;
	moodFilterListeners.clear();
};

const subscribeMoodFilter = (listener: () => void) => {
	moodFilterListeners.add(listener);
	return () => moodFilterListeners.delete(listener);
};

const getMoodFilterSnapshot = () => moodFilterStore;

export const useWatchlistMoodFilter = () => {
	const moodFilter = useSyncExternalStore(subscribeMoodFilter, getMoodFilterSnapshot, () => EMPTY_MOOD_FILTER);
	const setMoodFilter = useCallback(setWatchlistMoodFilter, []);
	return [moodFilter, setMoodFilter] as const;
};
