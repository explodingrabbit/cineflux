'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { HighlightedPathFilm } from '@/components/PathFilmCard';

const HIGHLIGHT_HIDE_DELAY_MS = 100;

export function usePathFilmHighlight() {
	const [highlighted, setHighlighted] = useState<HighlightedPathFilm | null>(null);
	const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const onHighlightChange = useCallback((next: HighlightedPathFilm | null) => {
		if (hideTimeoutRef.current) {
			clearTimeout(hideTimeoutRef.current);
			hideTimeoutRef.current = null;
		}
		if (next) {
			setHighlighted(next);
		} else {
			hideTimeoutRef.current = setTimeout(() => setHighlighted(null), HIGHLIGHT_HIDE_DELAY_MS);
		}
	}, []);

	useEffect(() => () => {
		if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
	}, []);

	return { highlighted, onHighlightChange };
}
