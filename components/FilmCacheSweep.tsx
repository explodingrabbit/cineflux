'use client';

import { useEffect } from 'react';
import { sweepFilmCaches } from '@/lib/cache/browser';

// Where requestIdleCallback is missing, a short delay keeps the sweep off the
// first render.
const FALLBACK_DELAY_MS = 1000;

// Tidies the browser's film caches once per page load, when the page is idle.
export default function FilmCacheSweep() {
	useEffect(() => {
		if (typeof window.requestIdleCallback === 'function') {
			const handle = window.requestIdleCallback(() => sweepFilmCaches());
			return () => window.cancelIdleCallback(handle);
		}
		const handle = window.setTimeout(() => sweepFilmCaches(), FALLBACK_DELAY_MS);
		return () => window.clearTimeout(handle);
	}, []);

	return null;
}
