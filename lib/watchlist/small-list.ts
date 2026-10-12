import type { WatchlistEntry } from './index';

// Up to this many films (watched or not), the landing page drops its
// filters for a plain grid plus suggestions — WatchlistHome's few mode. Total
// films rather than unwatched, so marking one watched mid-visit can't flip
// the layout. A guess; see plans/small-watchlist-suggestions-plan.md.
export const SMALL_WATCHLIST_MAX_FILMS = 5;

export const isSmallWatchlist = (watchlist: WatchlistEntry[]): boolean =>
	watchlist.length > 0 && watchlist.length <= SMALL_WATCHLIST_MAX_FILMS;
