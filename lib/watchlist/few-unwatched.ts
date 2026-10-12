import type { WatchlistEntry } from './index';
import { countQueued } from './queue';

// Up to this many unwatched films, the landing page drops its filters for a
// plain grid plus suggestions — WatchlistHome's few mode. The filters only
// ever narrow the unwatched films, so a long list that's mostly watched has
// as little to filter as a short one. app/page.tsx holds the mode for the
// rest of the visit, so marking films watched (or adding suggestions) can't
// flip it mid-visit. A guess; see plans/small-watchlist-suggestions-plan.md.
export const FEW_UNWATCHED_MAX = 5;

export const hasFewUnwatched = (watchlist: WatchlistEntry[]): boolean =>
	watchlist.length > 0 && countQueued(watchlist) <= FEW_UNWATCHED_MAX;
