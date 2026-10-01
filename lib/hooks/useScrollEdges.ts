'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Direction = 'left' | 'right';
type Axis = 'x' | 'y';

export const useScrollEdges = <T extends HTMLElement>(axis: Axis = 'x') => {
	const ref = useRef<T>(null);
	const [atStart, setAtStart] = useState(true);
	const [atEnd, setAtEnd] = useState(true);

	const update = useCallback(() => {
		const el = ref.current;
		if (!el) return;
		if (axis === 'x') {
			setAtStart(el.scrollLeft <= 0);
			setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
		} else {
			setAtStart(el.scrollTop <= 0);
			setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
		}
	}, [axis]);

	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		update();
		el.addEventListener('scroll', update, { passive: true });
		// Catches the container's own box resizing (e.g. viewport resize).
		const resizeObserver = new ResizeObserver(update);
		resizeObserver.observe(el);
		// Catches its *content* changing size — e.g. images loading in and
		// growing their cards well after this effect's initial update() runs,
		// growing scrollWidth without ever changing el's own (overflow-clipped)
		// box size, which is all ResizeObserver above ever sees.
		const mutationObserver = new MutationObserver(update);
		mutationObserver.observe(el, { childList: true, subtree: true });
		window.addEventListener('resize', update);
		return () => {
			el.removeEventListener('scroll', update);
			resizeObserver.disconnect();
			mutationObserver.disconnect();
			window.removeEventListener('resize', update);
		};
		// No dependency array: `ref.current` can point at a brand-new element
		// after a conditional unmount/remount (e.g. WatchlistPanel swapping its
		// whole view) without `deps` (a proxy for "content changed") changing
		// alongside it, which left the new element's listeners never attached.
		// Re-running after every render keeps this in sync with whatever
		// element the ref currently holds; React already skips the re-render
		// that would trigger this when atStart/atEnd don't actually change, so
		// this doesn't thrash during ordinary scrolling.
	});

	const scrollByPage = useCallback((direction: Direction) => {
		const el = ref.current;
		if (!el) return;
		const amount = el.clientWidth * 0.9;
		el.scrollBy({ left: direction === 'left' ? -amount : amount, behavior: 'smooth' });
	}, []);

	return { ref, atStart, atEnd, scrollByPage };
};
