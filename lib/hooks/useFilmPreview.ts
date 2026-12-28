'use client';

import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { preloadFilmDetails } from './useFilmDetails';

export type OpenFilmPreview = {
	filmId: number;
	// `panel` beside the card, or `sheet`: a modal dialog.
	mode: 'panel' | 'sheet';
	// The CSS anchor name of the card it opened from.
	anchorName: string;
	// The card's link, which takes focus back when the panel closes.
	link: HTMLAnchorElement;
	// The page's scroll position when it opened, for the sheet's scroll lock.
	scrollY: number;
};

export type OpenFilmPreviewHandler = (filmId: number, anchorName: string, link: HTMLAnchorElement) => void;

// The panel needs a fine pointer to reach it beside the card, room on the
// screen and anchor positioning; anything else gets the sheet.
const previewMode = (): OpenFilmPreview['mode'] => {
	if (window.matchMedia('(max-width: 768px)').matches) return 'sheet';
	if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return 'sheet';
	if (!CSS.supports('anchor-name: --a')) return 'sheet';
	return 'panel';
};

/**
 * The film whose preview is open, for a set of cards sharing one preview.
 * `open` keeps its identity, so memoised cards can take it. Opening the card
 * whose panel is open closes it instead.
 *
 * `holdOffHoverPanel` keeps a card's hover panel shut when the panel hands
 * focus back to it, since the hover panel opens on focus.
 *
 * `shown` is the preview to draw: the open one, or else a panel that's been
 * closed, `isClosing`, until it reports through `closed` that its closing
 * transition has finished. Opening a preview drops a closing one at once.
 */
export function useFilmPreview(holdOffHoverPanel?: (anchorName: string) => void) {
	const [preview, setPreview] = useState<OpenFilmPreview | null>(null);
	const [closing, setClosing] = useState<OpenFilmPreview | null>(null);
	const previewRef = useRef(preview);
	previewRef.current = preview;
	const holdOffRef = useRef(holdOffHoverPanel);
	holdOffRef.current = holdOffHoverPanel;

	const open = useCallback<OpenFilmPreviewHandler>((filmId, anchorName, link) => {
		const current = previewRef.current;
		if (current?.mode === 'panel' && current.anchorName === anchorName) {
			setClosing(current);
			setPreview(null);
			return;
		}
		setClosing(null);
		setPreview({ filmId, mode: previewMode(), anchorName, link, scrollY: window.scrollY });
	}, []);

	// returnFocus: move focus back to the card's link, for a panel closed
	// from inside it.
	const close = useCallback((returnFocus = false) => {
		const current = previewRef.current;
		if (returnFocus && current?.mode === 'panel' && current.link.isConnected) {
			holdOffRef.current?.(current.anchorName);
			current.link.focus({ preventScroll: true });
		}
		if (current?.mode === 'panel') setClosing(current);
		setPreview(null);
	}, []);

	const closed = useCallback(() => setClosing(null), []);

	return { preview, shown: preview ?? closing, isClosing: !preview && closing !== null, open, close, closed };
}

/**
 * A card link's handlers, which open the film's preview in place of following
 * the link. Ctrl, Cmd, Shift and Alt clicks are left to the link, as is any
 * other button, so the card can still be opened in a new tab or window. The
 * preview's details start loading on the press, ahead of the click.
 */
export const previewLinkProps = (filmId: number, open: (link: HTMLAnchorElement) => void) => ({
	onPointerDown: (event: PointerEvent<HTMLAnchorElement>) => {
		if (event.button === 0) preloadFilmDetails(String(filmId)).catch(() => {});
	},
	onClick: (event: MouseEvent<HTMLAnchorElement>) => {
		if (event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		open(event.currentTarget);
	},
});
