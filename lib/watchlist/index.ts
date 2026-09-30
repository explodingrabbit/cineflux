'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type FilmTone = {
	energy: number;
	impact: number;
	world: number;
	stimulus: number;
	tone: number;
	logic: number;
	confidence: 'high' | 'medium' | 'low';
};

export const MOOD_AXES = ['energy', 'impact', 'world', 'stimulus', 'tone', 'logic'] as const;
export type MoodAxis = (typeof MOOD_AXES)[number];

// -1/1 = which pole of the axis is picked, 0 = "Any" (axis not filtered).
export type MoodFilter = Record<MoodAxis, -1 | 0 | 1>;

export const EMPTY_MOOD_FILTER: MoodFilter = {
	energy: 0,
	impact: 0,
	world: 0,
	stimulus: 0,
	tone: 0,
	logic: 0,
};

// Single source of truth for axis copy — read by both the filter grid and the
// summary pill so their labels can't drift apart.
export const MOOD_AXIS_LABELS: Record<MoodAxis, { negative: string; positive: string; legend: string }> = {
	energy: { negative: 'Slow burn', positive: 'Fast paced', legend: 'Energy' },
	impact: { negative: 'Bleak', positive: 'Hopeful', legend: 'Impact' },
	world: { negative: 'Grounded', positive: 'Fantastical', legend: 'World' },
	stimulus: { negative: 'Realistic', positive: 'Stylised', legend: 'Stimulus' },
	tone: { negative: 'Earnest', positive: 'Self-aware', legend: 'Tone' },
	logic: { negative: 'Legible', positive: 'Surreal', legend: 'Logic' },
};

// A film with no tone score at all can't match any active filter — there's
// nothing to check it against. 0 is treated as a genuine "balanced" score
// (the scoring prompt asks for that explicitly), so a picked pole requires a
// strict sign match rather than a >=1 magnitude threshold.
const axisMatches = (entry: WatchlistEntry, filter: MoodFilter, axis: MoodAxis): boolean => {
	const pick = filter[axis];
	if (pick === 0 || !entry.tone) return false;
	const score = entry.tone[axis];
	return pick === -1 ? score < 0 : score > 0;
};

const matchedMoodAxes = (entry: WatchlistEntry, filter: MoodFilter): MoodAxis[] =>
	MOOD_AXES.filter(axis => axisMatches(entry, filter, axis));

// How many axes the current filter has picked. Shared by matchesMoodFilter,
// isFullMoodMatch, and the "2+ picks" check that gates queue grouping in
// WatchlistPanel.
export const pickedMoodAxisCount = (filter: MoodFilter): number =>
	MOOD_AXES.filter(axis => filter[axis] !== 0).length;

// Picked axes are OR'd together — a film only needs to hit one of the
// selected moods to qualify — since requiring every axis at once made
// multi-mood filters collapse to near-empty results.
export const matchesMoodFilter = (entry: WatchlistEntry, filter: MoodFilter): boolean => {
	if (pickedMoodAxisCount(filter) === 0) return true;
	if (!entry.tone) return false;

	return matchedMoodAxes(entry, filter).length > 0;
};

// Whether an entry matches every picked axis, not just some of them. Used to
// split OR'd matches into "full match" vs "partial match" groups once 2+ axes
// are picked — at 0 or 1 picks "some" and "every" are the same concept, so
// callers should only branch on this once pickedMoodAxisCount(filter) >= 2.
export const isFullMoodMatch = (entry: WatchlistEntry, filter: MoodFilter): boolean => {
	const pickedCount = pickedMoodAxisCount(filter);
	return pickedCount === 0 || matchedMoodAxes(entry, filter).length === pickedCount;
};

export const isMoodFilterActive = (filter: MoodFilter): boolean =>
	MOOD_AXES.some(axis => filter[axis] !== 0);

// How strongly a film leans toward the picked poles. Since matchesMoodFilter
// OR's axes together, a picked axis is no longer guaranteed to be on the
// right side of zero for an entry that passes — an axis the film misses
// contributes nothing, so films matching more of the selected moods (and
// matching them more strongly) rank above films that only hit one. Used to
// rank matches, not to decide them.
export const moodMatchStrength = (entry: WatchlistEntry, filter: MoodFilter): number =>
	matchedMoodAxes(entry, filter).reduce((total, axis) => total + Math.abs(entry.tone![axis]), 0);

export type MatchedMoodTag = { label: string; strength: number };

// The human-readable pole label (plus how strongly the film leans on that
// axis) for each axis a film actually matched, strongest lean first — for
// showing "why" a row matched, alongside moodMatchStrength's aggregate "how
// well" it matched overall. strength is always 1 or 2, since scoreFilmTone
// scores every axis as an integer from -2 to 2 and a tag is only ever shown
// for a nonzero score.
export const matchedMoodTags = (entry: WatchlistEntry, filter: MoodFilter): MatchedMoodTag[] =>
	matchedMoodAxes(entry, filter)
		.sort((a, b) => Math.abs(entry.tone![b]) - Math.abs(entry.tone![a]))
		.map(axis => ({
			label: filter[axis] === -1 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive,
			strength: Math.abs(entry.tone![axis]),
		}));

export type FilmToneTag = { label: string; strength: number };

// Every nonzero axis of a film's own tone, strongest first — unlike
// matchedMoodTags above (which only surfaces axes a MoodFilter picked and
// matched), this is unconditional: for the film detail page's own "here's
// this film's tone" display, which has no filter in play. A balanced (0)
// axis contributes nothing to show, same "genuine balanced score" reasoning
// as axisMatches. Kept separate from matchedMoodTags rather than merged into
// it — the two select axes by genuinely different criteria (filter-picked-
// and-matching vs. simply nonzero), and forcing a shared implementation
// would obscure both.
export const describeFilmTone = (tone: FilmTone): FilmToneTag[] =>
	MOOD_AXES.filter(axis => tone[axis] !== 0)
		.sort((a, b) => Math.abs(tone[b]) - Math.abs(tone[a]))
		.map(axis => ({
			label: tone[axis] < 0 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive,
			strength: Math.abs(tone[axis]),
		}));

// The human-readable pole label for each picked mood axis, regardless of
// whether any entry matches it — for the results-view summary pill, which no
// longer knows about MoodFilter directly (see FilterSummaryPill.tsx).
export const pickedMoodLabels = (filter: MoodFilter): string[] =>
	MOOD_AXES.filter(axis => filter[axis] !== 0)
		.map(axis => (filter[axis] === -1 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive));

// Genre is a flat, open multi-select — unlike mood's fixed six bipolar axes,
// there's no "opposite genre" concept and the set of possible values is
// whatever's actually on the user's watchlist, so a plain array is simpler
// than a Record keyed by a fixed axis set.
export type GenreFilter = string[];

export const isGenreFilterActive = (genres: GenreFilter): boolean => genres.length > 0;

// OR semantics, same rationale as matchesMoodFilter: requiring every picked
// genre at once would collapse a multi-genre pick to near-empty results.
export const matchesGenreFilter = (entry: WatchlistEntry, genres: GenreFilter): boolean => {
	if (genres.length === 0) return true;
	if (!entry.genres) return false;
	return entry.genres.some(genre => genres.includes(genre));
};

// How many of the picked genres this entry actually has — the secondary sort
// key used to rank within whatever mood-based ordering already exists (or
// the primary key when no mood axis is picked at all).
export const genreMatchCount = (entry: WatchlistEntry, genres: GenreFilter): number =>
	entry.genres ? entry.genres.filter(genre => genres.includes(genre)).length : 0;

// The picked genres this entry actually has, in the entry's own genre order —
// for showing "why" a row matched, alongside genreMatchCount's "how many".
export const matchedGenreLabels = (entry: WatchlistEntry, genres: GenreFilter): string[] =>
	entry.genres ? entry.genres.filter(genre => genres.includes(genre)) : [];

// Every genre actually present across the watchlist, with how many entries
// have it — the option list for the genre filter chips, so a pick can never
// return zero results. Sorted by count descending, then name ascending as a
// stable tie-break.
export const genreCountsForWatchlist = (watchlist: WatchlistEntry[]): Array<{ name: string; count: number }> => {
	const counts = new Map<string, number>();
	for (const entry of watchlist) {
		for (const genre of entry.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
	}
	return [...counts.entries()]
		.map(([name, count]) => ({ name, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

// English "or"-list join for the genre summary pill — "Horror", "Horror or
// Comedy", "Horror, Comedy or Sci-fi". Hand-rolled rather than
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

export type QueueSortMode = 'best' | 'added' | 'title' | 'yearDesc' | 'yearAsc';

export const QUEUE_SORT_OPTIONS: Array<{ id: QueueSortMode; label: string }> = [
	{ id: 'best', label: 'Best match' },
	{ id: 'added', label: 'Recently added' },
	{ id: 'title', label: 'Title A–Z' },
	{ id: 'yearDesc', label: 'Year, newest' },
	{ id: 'yearAsc', label: 'Year, oldest' },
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
