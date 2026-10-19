import type { WatchlistEntry } from './index';

// Genre is a flat, open multi-select — unlike mood's fixed six bipolar axes,
// there's no "opposite genre" concept and the set of possible values is
// whatever's actually on the user's watchlist, so a plain array is simpler
// than a Record keyed by a fixed axis set.
export type GenreFilter = string[];

export const EMPTY_GENRE_FILTER: GenreFilter = [];

export const isGenreFilterActive = (genres: GenreFilter): boolean => genres.length > 0;

// OR semantics: requiring every picked genre at once would collapse a
// multi-genre pick to near-empty results.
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

const countGenres = (entries: WatchlistEntry[]): Map<string, number> => {
	const counts = new Map<string, number>();
	for (const entry of entries) {
		for (const genre of entry.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
	}
	return counts;
};

// Every genre actually present across the watchlist — the option list for the
// genre filter chips. Ordered by how common each is across the whole
// watchlist, then by name, so a chip keeps its place as other filters change.
// Each count is over `counted` instead, which may be narrower and leave some
// genres at 0.
export const genreCountsForWatchlist = (
	watchlist: WatchlistEntry[],
	counted: WatchlistEntry[] = watchlist
): Array<{ name: string; count: number }> => {
	const totals = countGenres(watchlist);
	const counts = counted === watchlist ? totals : countGenres(counted);
	return [...totals.entries()]
		.sort(([aName, aTotal], [bName, bTotal]) => bTotal - aTotal || aName.localeCompare(bName))
		.map(([name]) => ({ name, count: counts.get(name) ?? 0 }));
};
