'use client';

import { useCallback, useState, type MouseEvent } from 'react';

export type OpenFilmPreview = {
	filmId: number;
	// The CSS anchor name of the card it opened from.
	anchorName: string;
	// The page's scroll position when it opened, for the scroll lock.
	scrollY: number;
};

// Opens the film's preview and returns true, or returns false where cards
// lead straight to the film's page instead.
export type OpenFilmPreviewHandler = (filmId: number, anchorName: string) => boolean;

// Touch screens and phone widths get the preview; elsewhere a card still
// leads straight to the film's page.
const opensPreview = () =>
	window.matchMedia('(max-width: 768px)').matches || !window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * The film whose preview is open, for a set of cards sharing one preview.
 * `open` keeps its identity, so memoised cards can take it.
 */
export function useFilmPreview() {
	const [preview, setPreview] = useState<OpenFilmPreview | null>(null);

	const open = useCallback<OpenFilmPreviewHandler>((filmId, anchorName) => {
		if (!opensPreview()) return false;
		setPreview({ filmId, anchorName, scrollY: window.scrollY });
		return true;
	}, []);

	const close = useCallback(() => setPreview(null), []);

	return { preview, open, close };
}

/**
 * A card link's click handler that opens the preview in place of following
 * the link. Ctrl, Cmd, Shift and Alt clicks are left to the link, as is any
 * other button, so the card can still be opened in a new tab or window.
 */
export const previewOnPlainClick = (open: () => boolean) => (event: MouseEvent<HTMLAnchorElement>) => {
	if (event.defaultPrevented || event.button !== 0) return;
	if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	if (open()) event.preventDefault();
};
