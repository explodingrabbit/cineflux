import type { FilmTone } from '@/lib/tone';
import type { WatchlistEntry } from './index';
import type { WatchlistProvider } from './providers';

// One film on a shared watchlist, as the public route sends it. Nothing about
// the sharer: no dates, watched state or region.
export type SharedFilm = {
	filmId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	genres?: string[];
	// Minutes.
	runtime?: number;
	tone?: FilmTone;
};

// What the public route sends for a link. name is null when the sharer gave
// none.
export type SharedWatchlist = { name: string | null; films: SharedFilm[] };

// Keyed by filmId.
export type SharedFilmProviders = Record<number, WatchlistProvider[]>;

// The route sends no dates, so each entry gets a made-up addedAt that follows
// its place in the list (newest first), for the "Recently added" and "First
// added" sorts. Never saved: adding the film makes a fresh entry instead.
export const sharedFilmToEntry = (film: SharedFilm, index: number, count: number): WatchlistEntry => ({
	...film,
	addedAt: new Date((count - index) * 1000).toISOString(),
});

// The visitor's own entry for a film added from a shared list: added now,
// with what's already known about the film carried over.
export const ownEntryFromShared = (entry: WatchlistEntry): WatchlistEntry => ({
	filmId: entry.filmId,
	title: entry.title,
	year: entry.year,
	posterPath: entry.posterPath,
	addedAt: new Date().toISOString(),
	...(entry.genres ? { genres: entry.genres } : {}),
	...(typeof entry.runtime === 'number' ? { runtime: entry.runtime } : {}),
	...(entry.tone ? { tone: entry.tone } : {}),
});
