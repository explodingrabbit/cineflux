'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Direction = 'left' | 'right';

export const useScrollEdges = <T extends HTMLElement>(deps: unknown[] = []) => {
	const ref = useRef<T>(null);
	const [atStart, setAtStart] = useState(true);
	const [atEnd, setAtEnd] = useState(true);

	const update = useCallback(() => {
		const el = ref.current;
		if (!el) return;
		setAtStart(el.scrollLeft <= 0);
		setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
	}, []);

	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		update();
		el.addEventListener('scroll', update, { passive: true });
		const observer = new ResizeObserver(update);
		observer.observe(el);
		window.addEventListener('resize', update);
		return () => {
			el.removeEventListener('scroll', update);
			observer.disconnect();
			window.removeEventListener('resize', update);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [update, ...deps]);

	const scrollByPage = useCallback((direction: Direction) => {
		const el = ref.current;
		if (!el) return;
		const amount = el.clientWidth * 0.9;
		el.scrollBy({ left: direction === 'left' ? -amount : amount, behavior: 'smooth' });
	}, []);

	return { ref, atStart, atEnd, scrollByPage };
};
