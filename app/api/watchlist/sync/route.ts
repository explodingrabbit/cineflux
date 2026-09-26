import { NextResponse, type NextRequest } from 'next/server';
import { getUserSub } from '@/lib/cognito/server';
import { queryWatchlistEntries, putWatchlistEntry } from '@/lib/watchlist/db';
import { mergeEntries, isValidEntry } from '@/lib/watchlist/merge';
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
		// calls instead. Merge is add-only (never deletes rows), so this only
		// ever needs to (re-)write the merged set, not reconcile removals.
		await Promise.all(merged.map(entry => putWatchlistEntry(sub, entry)));

		return NextResponse.json({ status: 'ok', entries: merged }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
