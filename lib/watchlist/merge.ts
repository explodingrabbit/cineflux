import type { WatchlistEntry } from '@/lib/watchlist';

const OPTIONAL_TIMESTAMPS = ['watchedAt', 'lastAddedAt', 'removedAt'] as const;

export const withoutWatched = (entry: WatchlistEntry): WatchlistEntry => {
	const unwatched = { ...entry };
	delete unwatched.watchedAt;
	delete unwatched.watchedOnly;
	return unwatched;
};

export const isValidEntry = (entry: unknown): entry is WatchlistEntry => {
	if (!entry || typeof entry !== 'object') return false;
	const e = entry as Record<string, unknown>;
	if (typeof e.filmId !== 'number' || typeof e.addedAt !== 'string') return false;
	if (e.watchedOnly !== undefined && typeof e.watchedOnly !== 'boolean') return false;
	return OPTIONAL_TIMESTAMPS.every(field => e[field] === undefined || typeof e[field] === 'string');
};

// The most recent add this record knows about. Usually just addedAt, but a
// merge that kept an earlier addedAt (see mergeWatchlistRecords) carries the
// later one along as lastAddedAt, so a removal falling between the two can't
// erase an add that came after it.
export const latestAdd = (entry: WatchlistEntry): string =>
	entry.lastAddedAt && entry.lastAddedAt > entry.addedAt ? entry.lastAddedAt : entry.addedAt;

// `timestamp`, or 1ms after `after` when it isn't already later. For
// stamping a local remove or re-add: the record's existing timestamps may
// come from a device whose clock is ahead of this one, and a removal stamped
// before the add it's meant to undo (or vice versa) wouldn't change whether
// the film is on the list at all.
export const timestampAfter = (timestamp: string, after: string): string =>
	Date.parse(timestamp) > Date.parse(after) ? timestamp : new Date(Date.parse(after) + 1).toISOString();

// A record is a tombstone once its most recent removal is at or after its
// most recent add — removal wins a tie. Tombstones stay in storage (local and
// DynamoDB) so a stale copy elsewhere can't bring the film back; everything
// the UI shows is filtered through this.
export const isLive = (entry: WatchlistEntry): boolean =>
	!entry.removedAt || latestAdd(entry) > entry.removedAt;

// Merges every copy of a single film's record (local, remote, ...) into one.
// The latest removal is applied first, discarding any copy whose adds all
// predate it; only then does the earliest-addedAt rule pick between the
// surviving copies. The other order would let a stale copy's early addedAt
// win, and then lose to the removal, wiping a re-add that came after it.
//
// The result keeps removedAt (so stale copies stay discarded on later
// merges) and lastAddedAt (so a later removal between addedAt and it can't
// discard this record outright). Whether the film ends up live is therefore
// independent of merge order and grouping; addedAt itself only stays exact
// for up to two separate adds after the latest removal, which is fine for
// what it's used for (the "Recently added" sort).
//
// Fields other than the lifecycle timestamps — title, tone, genres, or one
// this version of the app doesn't model — come from the chosen copy, falling
// back to any copy that has them, tombstones included. Tone and genres are
// computed once per film, asynchronously, so a copy racing in without them
// mustn't erase them, and a re-add should reuse them rather than re-score.
export const mergeWatchlistRecords = (records: WatchlistEntry[]): WatchlistEntry => {
	const removedAt = records
		.map(record => record.removedAt)
		.filter((value): value is string => Boolean(value))
		.reduce<string | undefined>((latest, value) => (!latest || value > latest ? value : latest), undefined);

	// The earliest add this record knows about that came after the latest
	// removal, or undefined when it has none.
	const addAfterRemoval = (record: WatchlistEntry): string | undefined => {
		if (!removedAt || record.addedAt > removedAt) return record.addedAt;
		const latest = latestAdd(record);
		return latest > removedAt ? latest : undefined;
	};

	const candidates = records.filter(record => addAfterRemoval(record) !== undefined);
	const pool = candidates.length > 0 ? candidates : records;
	const addedAtOf = (record: WatchlistEntry) => addAfterRemoval(record) ?? record.addedAt;
	// Strict `<`, so the first-encountered copy wins a tie.
	let base = pool[0];
	for (const record of pool.slice(1)) {
		if (addedAtOf(record) < addedAtOf(base)) base = record;
	}

	const merged: WatchlistEntry = { ...Object.assign({}, ...records), ...base, addedAt: addedAtOf(base) };
	for (const field of OPTIONAL_TIMESTAMPS) delete merged[field];
	delete merged.watchedOnly;
	if (removedAt) merged.removedAt = removedAt;
	if (candidates.length === 0) return merged;

	const lastAddedAt = candidates.map(latestAdd).reduce((latest, value) => (value > latest ? value : latest));
	if (lastAddedAt > merged.addedAt) merged.lastAddedAt = lastAddedAt;

	// Watched on any surviving copy means watched; the earliest wins, as the
	// first "I watched this". A watch from before the latest removal belongs
	// to the film's previous time on the list, so it doesn't count.
	const watchedAt = candidates
		.map(record => record.watchedAt)
		.filter((value): value is string => Boolean(value) && (!removedAt || value! > removedAt))
		.reduce<string | undefined>((earliest, value) => (!earliest || value < earliest ? value : earliest), undefined);
	if (watchedAt) merged.watchedAt = watchedAt;

	// A copy without the flag was queued at some point, so the film only stays
	// watched-only when every surviving copy says so.
	if (watchedAt && candidates.every(record => record.watchedOnly)) merged.watchedOnly = true;

	return merged;
};

// Merges two whole watchlists (tombstones included) by filmId — the sign-in
// sync. Deterministic and idempotent, so it's safe to retry after a flaky
// response.
export const mergeEntries = (remote: WatchlistEntry[], local: WatchlistEntry[]): WatchlistEntry[] => {
	const byFilmId = new Map<WatchlistEntry['filmId'], WatchlistEntry[]>();
	for (const entry of [...remote, ...local]) {
		const existing = byFilmId.get(entry.filmId);
		if (existing) existing.push(entry);
		else byFilmId.set(entry.filmId, [entry]);
	}

	return [...byFilmId.values()]
		.map(mergeWatchlistRecords)
		.sort((a, b) => a.addedAt.localeCompare(b.addedAt));
};

// Resolves one device's write of a record (add, remove, watched toggle)
// against the copy already stored. Same as a merge, except for watched
// state: when the written record survives the merge, its watchedAt and
// watchedOnly (present or not) are the user's latest explicit choice, so they
// replace the stored ones rather than being OR'd with them — otherwise
// un-watching could never stick. A write that loses to a later removal
// changes nothing.
export const resolveEntryWrite = (existing: WatchlistEntry | null, incoming: WatchlistEntry): WatchlistEntry => {
	if (!existing) return incoming;

	const merged = mergeWatchlistRecords([existing, incoming]);
	const incomingSurvives = !merged.removedAt || latestAdd(incoming) > merged.removedAt;
	if (!isLive(merged) || !incomingSurvives) return merged;

	const written = withoutWatched(merged);
	if (incoming.watchedAt && (!merged.removedAt || incoming.watchedAt > merged.removedAt)) {
		written.watchedAt = incoming.watchedAt;
		if (incoming.watchedOnly) written.watchedOnly = true;
	}
	return written;
};
