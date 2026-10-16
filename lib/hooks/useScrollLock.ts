'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Locks background scroll while `isLocked` is true. Plain `overflow: hidden`
 * snaps scroll position to 0 the instant it's applied, discarding where the
 * user was on the page, so instead pin body to `position: fixed` at its
 * current scroll offset and restore it when unlocked.
 *
 * Returns `captureScrollPosition`, which callers must invoke synchronously
 * at the moment they trigger the open (e.g. inside the click handler, before
 * calling `showModal()`) — by the time this hook's own effect runs, the
 * opening UI's child effects (dialog autofocus, etc.) may have already
 * scrolled the page themselves.
 *
 * `presetScrollY`, when given, is used instead of that internally-captured
 * ref — for a caller whose own trigger (e.g. a shared store's `open()`
 * action) already captured `window.scrollY` itself, synchronously, from a
 * different part of the tree than the one rendering this lock.
 */
export function useScrollLock(isLocked: boolean, presetScrollY?: number) {
	const scrollYRef = useRef(0);

	useEffect(() => {
		if (!isLocked) return;
		const scrollY = presetScrollY ?? scrollYRef.current;
		document.documentElement.style.overflow = 'hidden';
		document.body.style.position = 'fixed';
		document.body.style.top = `-${scrollY}px`;
		document.body.style.left = '0';
		document.body.style.right = '0';

		return () => {
			document.documentElement.style.overflow = '';
			document.body.style.position = '';
			document.body.style.top = '';
			document.body.style.left = '';
			document.body.style.right = '';
			window.scrollTo(0, scrollY);
		};
		// presetScrollY intentionally omitted — read once per lock engagement,
		// the same render it flips true in, not re-applied if it changes while
		// still locked.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isLocked]);

	const captureScrollPosition = useCallback(() => {
		scrollYRef.current = window.scrollY;
	}, []);

	return captureScrollPosition;
}
