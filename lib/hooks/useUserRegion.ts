'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'cineflux:user-region-v1';
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const FALLBACK_REGION = 'AU';

type CachedRegion = {
	country: string;
	timestamp: number;
};

// The region already resolved on this device, if it's still fresh.
export const readCachedRegion = (): string | null => {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<CachedRegion>;
		if (typeof parsed.country !== 'string' || typeof parsed.timestamp !== 'number') return null;
		if (Date.now() - parsed.timestamp > CACHE_MAX_AGE_MS) return null;
		return parsed.country;
	} catch {
		return null;
	}
};

const writeCachedRegion = (country: string) => {
	try {
		const entry: CachedRegion = { country, timestamp: Date.now() };
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
	} catch {
		// private mode / quota exceeded — region just gets re-resolved next visit
	}
};

const resolveRegionFromCoords = async (latitude: number, longitude: number): Promise<string | null> => {
	try {
		const response = await fetch(
			`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
		);
		if (!response.ok) return null;
		const data = await response.json();
		return typeof data.countryCode === 'string' ? data.countryCode : null;
	} catch {
		return null;
	}
};

/**
 * Resolves an ISO country code for watch-provider lookups, using the
 * browser's Geolocation API (reverse-geocoded via BigDataCloud) rather than
 * a server-side geo header — this project deploys to AWS Amplify, which
 * doesn't inject one the way Vercel does. Falls back to AU on denial/error.
 *
 * `enabled` (default true) gates the whole lookup, cached or not — a caller
 * that's always mounted (e.g. the watchlist's background provider refresh)
 * passes false until there's an
 * actual reason to resolve a region, so a visitor who never touches
 * watch-provider filtering is never prompted for location on every page.
 */
export function useUserRegion(enabled: boolean = true): { region: string; loading: boolean } {
	const [region, setRegion] = useState<string | null>(null);

	useEffect(() => {
		if (!enabled) return;

		const cached = readCachedRegion();
		if (cached) {
			setRegion(cached);
			return;
		}

		if (typeof navigator === 'undefined' || !navigator.geolocation) {
			setRegion(FALLBACK_REGION);
			return;
		}

		navigator.geolocation.getCurrentPosition(
			async (position) => {
				const resolved = await resolveRegionFromCoords(
					position.coords.latitude,
					position.coords.longitude
				);
				if (resolved) {
					writeCachedRegion(resolved);
					setRegion(resolved);
				} else {
					setRegion(FALLBACK_REGION);
				}
			},
			() => {
				// Permission denied, timeout, or position unavailable.
				setRegion(FALLBACK_REGION);
			},
			{ timeout: 8000 }
		);
	}, [enabled]);

	return { region: region ?? FALLBACK_REGION, loading: enabled && region === null };
}
