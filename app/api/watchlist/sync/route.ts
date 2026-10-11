import { NextResponse, type NextRequest } from 'next/server';
import { getUserSub } from '@/lib/cognito/server';
import { queryWatchlistEntries, writeResolvedWatchlistEntry } from '@/lib/watchlist/db';
import { mergeEntries, mergeWatchlistRecords, isValidEntry } from '@/lib/watchlist/merge';
import type { WatchlistEntry } from '@/lib/watchlist';

export const POST = async (req: NextRequest) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	try {
		const body = await req.json();
		const localEntries: WatchlistEntry[] = Array.isArray(body?.entries)
			? body.entries.filter(isValidEntry)
			: [];

		const remoteEntries = await queryWatchlistEntries(sub);
		const merged = mergeEntries(remoteEntries, localEntries);

		// No BatchWriteItem permission on this table — individual UpdateItem
		// calls instead. Removals are tombstone rows, never deletes, so this
		// only ever needs to (re-)write the merged set. Each write re-merges
		// with the row if another device wrote it since the query above.
		const remoteById = new Map(remoteEntries.map(entry => [entry.filmId, entry]));
		const written = await Promise.all(merged.map(entry => writeResolvedWatchlistEntry(
			sub,
			entry.filmId,
			current => (current ? mergeWatchlistRecords([current, entry]) : entry),
			{ existing: remoteById.get(entry.filmId) ?? null }
		)));
		written.sort((a, b) => a.addedAt.localeCompare(b.addedAt));

		return NextResponse.json({ status: 'ok', entries: written }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
