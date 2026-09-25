import type { WatchlistEntry } from '@/lib/watchlist';

export const isValidEntry = (entry: unknown): entry is WatchlistEntry => {
	if (!entry || typeof entry !== 'object') return false;
	const e = entry as Record<string, unknown>;
	if (typeof e.filmId !== 'number' || typeof e.addedAt !== 'string') return false;
	if (e.watchedAt !== undefined && typeof e.watchedAt !== 'string') return false;
	return true;
};

// Union by filmId. For the non-watched fields, the earlier addedAt wins
// outright (whole entry, not just the timestamp) — same person's own
// actions across devices, so the earlier one reflects when they first
// decided to track it. `watchedAt` is merged independently of which side
// won that: if either side has one, the film is watched; if both do, the
// earlier wins (their first "I watched this" wins, same rationale as
// addedAt); local-only/remote-only films carry theirs across unchanged.
// `tone` is merged the same way, for a different reason: it's computed
// once, asynchronously, by the PUT that added the film (see
// addToWatchlistRemote in ./sync.ts) — a sync racing that PUT can see a
// copy of the film from before its tone landed on either side, and without
// this, that toneless copy would win outright and erase an already-computed
// tone. Deterministic and idempotent: re-running with the same local list
// against the just-written DB state produces the same merged result, safe
// to retry after a flaky response.
export const mergeEntries = (remote: WatchlistEntry[], local: WatchlistEntry[]): WatchlistEntry[] => {
	const byFilmId = new Map<WatchlistEntry['filmId'], WatchlistEntry[]>();
	for (const entry of [...remote, ...local]) {
		const existing = byFilmId.get(entry.filmId);
		if (existing) existing.push(entry);
		else byFilmId.set(entry.filmId, [entry]);
	}

	const merged: WatchlistEntry[] = [];
	for (const duplicates of byFilmId.values()) {
		let base = duplicates[0];
		for (const entry of duplicates.slice(1)) {
			if (entry.addedAt < base.addedAt) base = entry;
		}

		const watchedTimestamps = duplicates
			.map(entry => entry.watchedAt)
			.filter((watchedAt): watchedAt is string => Boolean(watchedAt));
		const watchedAt = watchedTimestamps.length > 0
			? watchedTimestamps.reduce((earliest, current) => (current < earliest ? current : earliest))
			: undefined;

		const tone = duplicates.find(entry => entry.tone)?.tone;

		merged.push({
			...base,
			...(watchedAt ? { watchedAt } : {}),
			...(tone ? { tone } : {}),
		});
	}

	return merged.sort((a, b) => a.addedAt.localeCompare(b.addedAt));
};
