import { authFetch } from '@/lib/api-fetch';
import { getWatchlist, replaceWatchlist, type WatchlistEntry } from '@/lib/watchlist';

// Fires once, right after a successful sign-in. Fails open: if the sync
// request errors (network, DynamoDB, etc.), local storage is left as-is
// and simply gets another chance on the next sign-in — a failed sync never
// blocks sign-in or the app being usable.
export async function syncWatchlistOnSignIn(accessToken: string): Promise<void> {
	try {
		const res = await authFetch('/api/watchlist/sync', accessToken, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ entries: getWatchlist() }),
		});
		if (!res.ok) return;

		const data: { entries?: WatchlistEntry[] } = await res.json();
		if (Array.isArray(data.entries)) replaceWatchlist(data.entries);
	} catch {
		// offline / request failed — local watchlist stays as the source of
		// truth until the next successful sign-in sync
	}
}
