'use client';

import { authFetch } from '@/lib/api-fetch';
import { onSignOut } from '@/lib/cognito/client';
import { createStore } from '@/lib/createStore';

// The signed-in user's share ID: undefined until looked up, null when they
// have never shared. In memory only, and forgotten on sign-out so the next
// account to sign in can't share this one's list.
const shareIdStore = createStore<string | null | undefined>(undefined);
let lookup: Promise<void> | undefined;

onSignOut(() => {
	shareIdStore.set(undefined);
	lookup = undefined;
});

export const useShareId = () => shareIdStore.useValue();

export const __resetShareLinkForTests = () => {
	shareIdStore.reset();
	lookup = undefined;
};

// Looks up an existing link without creating one, at most once at a time. A
// failure leaves it unknown, so the next press creates (or finds) it instead.
export function lookUpShareId(accessToken: string): Promise<void> {
	if (shareIdStore.get() !== undefined) return Promise.resolve();
	lookup ??= (async () => {
		try {
			const res = await authFetch('/api/watchlist/share', accessToken);
			if (!res.ok) return;
			const data: { shareId: string | null } = await res.json();
			if (shareIdStore.get() === undefined) shareIdStore.set(data.shareId);
		} catch {
			// left unknown
		} finally {
			lookup = undefined;
		}
	})();
	return lookup;
}

// Returns the existing link, or creates one. Throws if that fails.
export async function getOrCreateShareId(accessToken: string): Promise<string> {
	const known = shareIdStore.get();
	if (known) return known;
	const res = await authFetch('/api/watchlist/share', accessToken, { method: 'POST' });
	if (!res.ok) throw new Error(`Failed to create share link: ${res.status}`);
	const data: { shareId: string } = await res.json();
	shareIdStore.set(data.shareId);
	return data.shareId;
}

export const sharePageUrl = (shareId: string) => `${window.location.origin}/shared/${shareId}`;
