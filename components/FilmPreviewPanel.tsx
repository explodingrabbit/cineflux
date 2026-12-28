'use client';

import { useEffect, useLayoutEffect, useRef, type ComponentProps, type CSSProperties } from 'react';
import { useClosingTransition } from '@/lib/hooks/useClosingTransition';
import FilmPreview from './FilmPreview';
import styles from './FilmPreviewPanel.module.css';

type FilmPreviewPanelProps = Omit<ComponentProps<typeof FilmPreview>, 'onClose' | 'moreLikeThis' | 'linksVariant'> & {
	// The CSS anchor name of the card it opens beside.
	anchorName: string;
	// The card's link. A press anywhere on the card is left to the card.
	link: HTMLAnchorElement;
	// returnFocus: focus was inside the panel, so should go back to the card
	// rather than be lost.
	onClose: (returnFocus: boolean) => void;
	// Closed, and playing its closing transition, after which it calls
	// onClosed. It ignores the page meanwhile.
	isClosing?: boolean;
	onClosed?: () => void;
};

type PanelStyle = CSSProperties & { '--preview-anchor': string };

// It's a quick look, so scrolling the page or the card's row away from it
// closes it. A small allowance keeps a trackpad's nudge from doing so.
const CLOSE_ON_SCROLL_PX = 40;

const scrollsItself = (element: Element) => {
	const { overflowX, overflowY } = getComputedStyle(element);
	return [overflowX, overflowY].some(overflow => overflow === 'auto' || overflow === 'scroll');
};

// The film preview beside its card, for a mouse, where the hover panel shows.
// In the top layer, so a scrolling row can't clip it, but not modal: the page
// stays usable, and a press outside it or Escape closes it. Open while it's
// mounted and not closing. Opening moves focus into it.
export default function FilmPreviewPanel({ anchorName, link, onClose, isClosing = false, onClosed, ...previewProps }: FilmPreviewPanelProps) {
	const panelRef = useRef<HTMLDivElement>(null);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;
	useClosingTransition(panelRef, isClosing, onClosed);

	useLayoutEffect(() => {
		const panel = panelRef.current;
		if (!panel) return;
		return () => {
			if (panel.isConnected) panel.hidePopover();
		};
	}, []);

	// Reopening the card while it closes turns it around.
	useLayoutEffect(() => {
		const panel = panelRef.current;
		if (!panel) return;
		if (!isClosing) {
			panel.showPopover();
			panel.focus({ preventScroll: true });
			return;
		}
		panel.hidePopover();
	}, [isClosing]);

	useEffect(() => {
		const panel = panelRef.current;
		if (!panel || isClosing) return;
		// The card is the link's parent: the link is laid over it.
		const card = link.parentElement;
		const isInside = (target: EventTarget | null) =>
			target instanceof Node && (panel.contains(target) || Boolean(card?.contains(target)));
		// A modal dialog opened from the panel, such as the sign-in prompt,
		// takes its own presses and Escape, and leaves the panel open under it.
		const isInDialog = (target: EventTarget | null) => target instanceof Element && target.closest('dialog') !== null;
		const hasFocusInside = () => panel.contains(document.activeElement);

		const startY = window.scrollY;
		const rowStarts = new Map<Element, { left: number; top: number }>();
		for (let element = card?.parentElement; element && element !== document.body; element = element.parentElement) {
			if (scrollsItself(element)) rowStarts.set(element, { left: element.scrollLeft, top: element.scrollTop });
		}

		const handleScroll = (event: Event) => {
			let moved: number;
			if (event.target === document) {
				moved = Math.abs(window.scrollY - startY);
			} else {
				const row = event.target as Element;
				const start = rowStarts.get(row);
				if (!start) return;
				moved = Math.max(Math.abs(row.scrollLeft - start.left), Math.abs(row.scrollTop - start.top));
			}
			if (moved > CLOSE_ON_SCROLL_PX) onCloseRef.current(hasFocusInside());
		};
		const handlePointerDown = (event: PointerEvent) => {
			if (isInside(event.target) || isInDialog(event.target)) return;
			onCloseRef.current(hasFocusInside());
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || isInDialog(event.target)) return;
			onCloseRef.current(true);
		};

		document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
		document.addEventListener('pointerdown', handlePointerDown);
		document.addEventListener('keydown', handleKeyDown);
		return () => {
			document.removeEventListener('scroll', handleScroll, { capture: true });
			document.removeEventListener('pointerdown', handlePointerDown);
			document.removeEventListener('keydown', handleKeyDown);
		};
	}, [link, isClosing]);

	return (
		<div
			ref={panelRef}
			popover="manual"
			role="dialog"
			aria-label={previewProps.film.title}
			tabIndex={-1}
			className={styles.panel}
			style={{ '--preview-anchor': anchorName } as PanelStyle}
		>
			<FilmPreview {...previewProps} onClose={() => onClose(true)} linksVariant="icons" />
		</div>
	);
}
