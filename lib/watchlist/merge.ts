import type { WatchlistEntry } from '@/lib/watchlist';

export const isValidEntry = (entry: unknown): entry is WatchlistEntry => {
	if (!entry || typeof entry !== 'object') return false;
	const e = entry as Record<string, unknown>;
	return typeof e.filmId === 'number' && typeof e.addedAt === 'string';
};

// Union by filmId; when a film appears on both sides, the earlier addedAt
// wins outright (whole entry, not just the timestamp) — same person's own
// actions across devices, so the earlier one reflects when they first
// decided to track it. Deterministic and idempotent: re-running with the
// same local list against the just-written DB state produces the same
// merged result, safe to retry after a flaky response.
export const mergeEntries = (remote: WatchlistEntry[], local: WatchlistEntry[]): WatchlistEntry[] => {
	const byFilmId = new Map<WatchlistEntry['filmId'], WatchlistEntry>();
	for (const entry of [...remote, ...local]) {
		const existing = byFilmId.get(entry.filmId);
		if (!existing || entry.addedAt < existing.addedAt) {
			byFilmId.set(entry.filmId, entry);
		}
	}
	return Array.from(byFilmId.values()).sort((a, b) => a.addedAt.localeCompare(b.addedAt));
};
