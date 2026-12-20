'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Resets window scroll to the top whenever one of `deps` changes, but not on
 * back/forward navigation (popstate) — the browser already restores scroll
 * correctly on its own then, and forcing a reset would fight that.
 *
 * `skip`, when true, suppresses the reset for this particular dependency
 * change — e.g. while a scroll-locking modal is open, where scrolling would
 * either be invisible or get undone the instant the lock releases anyway;
 * the caller re-triggers once `skip` itself flips back to false.
 */
export function usePopstateAwareScrollReset(deps: readonly unknown[], skip = false): void {
	const isPopNavigation = useRef(false);
	const pathname = usePathname();
	const pathnameRef = useRef(pathname);
	pathnameRef.current = pathname;

	// Only a pop to another path counts. A pop that stays on the page, like
	// one closing a sheet that pushed its own history entry, would otherwise
	// leave the flag set and skip the next real reset.
	useEffect(() => {
		const onPopState = () => {
			if (window.location.pathname !== pathnameRef.current) isPopNavigation.current = true;
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);

	// deps is caller-supplied and deliberately spread into this array — this
	// hook's entire point is running the same reset logic against whatever
	// dependency list each caller needs, which can't be known statically here.
	useEffect(() => {
		if (skip) return;
		if (isPopNavigation.current) {
			isPopNavigation.current = false;
			return;
		}
		window.scrollTo(0, 0);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [...deps, skip]);
}
