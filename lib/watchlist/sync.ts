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

// Fire-and-forget, fail-open exactly like syncWatchlistOnSignIn above: the
// local mutation has already happened by the time these are called, so a
// failed request here just means the account copy is stale until the next
// successful call — never something to surface to the user or retry inline.
export async function addToWatchlistRemote(accessToken: string, entry: WatchlistEntry): Promise<void> {
	try {
		await authFetch(`/api/watchlist/${entry.filmId}`, accessToken, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: entry.title,
				year: entry.year,
				posterPath: entry.posterPath,
				addedAt: entry.addedAt,
			}),
		});
	} catch {
		// see syncWatchlistOnSignIn
	}
}

export async function removeFromWatchlistRemote(accessToken: string, filmId: number): Promise<void> {
	try {
		await authFetch(`/api/watchlist/${filmId}`, accessToken, { method: 'DELETE' });
	} catch {
		// see syncWatchlistOnSignIn
	}
}
