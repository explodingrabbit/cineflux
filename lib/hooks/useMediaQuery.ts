'use client';

import { useEffect, useState } from 'react';

// Starts false (matching SSR, where matchMedia doesn't exist) and corrects
// itself on mount — for content whose actual value differs by breakpoint
// (e.g. text), not layout, which CSS media queries already handle without
// this hook's mount-then-correct flicker.
export const useMediaQuery = (query: string): boolean => {
	const [matches, setMatches] = useState(false);

	useEffect(() => {
		const mql = window.matchMedia(query);
		setMatches(mql.matches);
		const listener = (e: MediaQueryListEvent) => setMatches(e.matches);
		mql.addEventListener('change', listener);
		return () => mql.removeEventListener('change', listener);
	}, [query]);

	return matches;
};

// Below the app's one shared breakpoint: the phone layout.
export const useIsMobile = (): boolean => useMediaQuery('(max-width: 768px)');
