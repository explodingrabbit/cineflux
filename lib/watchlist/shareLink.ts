'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/api-fetch';
import { onSignOut, useAuth } from '@/lib/cognito/client';
import { createStore } from '@/lib/createStore';

// name is null when the link has none.
export type ShareLink = { shareId: string; name: string | null };

// The signed-in user's link: undefined until looked up, null when they aren't
// sharing. In memory only, and forgotten on sign-out so the next account to
// sign in can't share this one's list.
const shareLinkStore = createStore<ShareLink | null | undefined>(undefined);
let lookup: Promise<void> | undefined;

onSignOut(() => {
	shareLinkStore.set(undefined);
	lookup = undefined;
});

export const useShareLink = () => shareLinkStore.useValue();
export const getShareLink = () => shareLinkStore.get();

export const __resetShareLinkForTests = () => {
	shareLinkStore.reset();
	lookup = undefined;
};

const jsonBody = (body: unknown): RequestInit => ({
	body: JSON.stringify(body),
	headers: { 'Content-Type': 'application/json' },
});

// Looks up an existing link without creating one, at most once at a time. A
// failure leaves it unknown.
export function lookUpShareLink(accessToken: string): Promise<void> {
	if (shareLinkStore.get() !== undefined) return Promise.resolve();
	lookup ??= (async () => {
		try {
			const res = await authFetch('/api/watchlist/share', accessToken);
			if (!res.ok) return;
			const data: { shareId: string | null; name: string | null } = await res.json();
			if (shareLinkStore.get() === undefined) {
				shareLinkStore.set(data.shareId ? { shareId: data.shareId, name: data.name } : null);
			}
		} catch {
			// left unknown
		} finally {
			lookup = undefined;
		}
	})();
	return lookup;
}

// The signed-in user's share ID: undefined while that's being found out, null
// when signed out, not sharing or the lookup failed.
export function useOwnShareId(): string | null | undefined {
	const auth = useAuth();
	const accessToken = auth.isAuthenticated ? auth.user?.access_token : undefined;
	const shareLink = useShareLink();
	const [settledToken, setSettledToken] = useState<string>();

	useEffect(() => {
		if (!accessToken) return;
		let isCurrent = true;
		lookUpShareLink(accessToken).then(() => {
			if (isCurrent) setSettledToken(accessToken);
		});
		return () => {
			isCurrent = false;
		};
	}, [accessToken]);

	if (auth.isLoading) return undefined;
	if (!accessToken) return null;
	if (shareLink !== undefined) return shareLink?.shareId ?? null;
	if (settledToken === accessToken) return null;
	return undefined;
}

// Returns the existing link, or creates one with this name. An existing link
// keeps its own name. Throws if that fails.
export async function createShareLink(accessToken: string, name: string): Promise<ShareLink> {
	const known = shareLinkStore.get();
	if (known) return known;
	const res = await authFetch('/api/watchlist/share', accessToken, { method: 'POST', ...jsonBody({ name }) });
	if (!res.ok) throw new Error(`Failed to create share link: ${res.status}`);
	const link: ShareLink = await res.json();
	shareLinkStore.set(link);
	return link;
}

// Throws if that fails, leaving the known name as it was.
export async function renameShareLink(accessToken: string, name: string): Promise<void> {
	const res = await authFetch('/api/watchlist/share', accessToken, { method: 'PATCH', ...jsonBody({ name }) });
	if (!res.ok) throw new Error(`Failed to rename share link: ${res.status}`);
	const data: { name: string | null } = await res.json();
	const known = shareLinkStore.get();
	if (known) shareLinkStore.set({ ...known, name: data.name });
}

// Throws if that fails, leaving the link known as it was.
export async function stopSharing(accessToken: string): Promise<void> {
	const res = await authFetch('/api/watchlist/share', accessToken, { method: 'DELETE' });
	if (!res.ok) throw new Error(`Failed to stop sharing: ${res.status}`);
	shareLinkStore.set(null);
}

export const sharePageUrl = (shareId: string) => `${window.location.origin}/shared/${shareId}`;

const isNotAllowed = (error: unknown) => error instanceof Error && error.name === 'NotAllowedError';

// The native share sheet is offered on phones and tablets only: on a desktop
// it's a poor substitute for copying.
export const canShareNatively = () =>
	typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

// tapAgain: the browser refused because too long had passed since the tap, as
// it can when the link had to be created first; another tap will work.
// failed: the link couldn't be copied, and needs copying by hand.
export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'tapAgain' | 'failed';

// Opens the share sheet where there is one, and copies the link otherwise or
// if the sheet fails. `waited`: the tap was followed by a wait.
export async function shareOrCopy(url: string, { waited = false, native = canShareNatively() } = {}): Promise<ShareOutcome> {
	if (native) {
		try {
			await navigator.share({ url });
			return 'shared';
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
			if (waited && isNotAllowed(error)) return 'tapAgain';
		}
	}

	try {
		await navigator.clipboard.writeText(url);
		return 'copied';
	} catch (error) {
		if (waited && isNotAllowed(error)) return 'tapAgain';
		return 'failed';
	}
}
