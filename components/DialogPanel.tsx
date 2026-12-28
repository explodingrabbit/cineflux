'use client';

import { useId, useRef, type MouseEvent, type ReactNode, type Ref, type RefObject, type TouchEvent } from 'react';
import { XIcon } from '@phosphor-icons/react';
import IconButton from './IconButton';
import MobileBackRow from './MobileBackRow';
import styles from './DialogPanel.module.css';

type DialogPanelProps = {
	dialogRef: RefObject<HTMLDialogElement | null>;
	onBackdropClick: (e: MouseEvent<HTMLDialogElement>) => void;
	title: string;
	// Escape hatch for a caller that needs to manage focus on the title
	// itself (e.g. a fallback focus-restore target).
	titleRef?: Ref<HTMLHeadingElement>;
	// e.g. a back button, rendered before the title.
	leading?: ReactNode;
	// e.g. a "Reset all" action, rendered after the title, before the close button.
	trailing?: ReactNode;
	// compact: a small centred card, and a bottom sheet on a phone that a
	// swipe down on its header closes.
	size?: 'panel' | 'compact';
	// On a phone, the full-screen panel's way out and its actions: a Back row
	// where the header was, in place of the close button, and an action bar
	// along the bottom. They're drawn inside the dialog because a modal
	// dialog makes the page's own header and bar inert. Ignored above the
	// breakpoint.
	mobileChrome?: DialogMobileChrome;
	// Leaves the title to screen readers on a phone. Only with mobileChrome,
	// whose Back row is then the panel's only header.
	hideTitleOnMobile?: boolean;
	// Leaves out the title row, close button and all, for content that has its
	// own. The title still names the dialog, and a compact sheet is swiped
	// down from the top of the content instead.
	hideHeader?: boolean;
	// The content pads itself and scrolls within the panel's height.
	contentScrolls?: boolean;
	className?: string;
	children: ReactNode;
};

export type DialogMobileChrome = {
	back: { label?: string; posterPath?: string | null };
	actionBar: ReactNode;
};

// Header-anchored, top-sheet modal shell shared by the app's modal panels
// (search, watchlist, ...) — styling only. The caller
// still owns the dialog's open/close wiring and body content. Every dialog
// gets a consistent title + close button; the close button just closes the
// native <dialog> directly, which fires the same `close` event Escape and
// backdrop-dismiss already do, so it reaches the caller's own onClose
// without any extra prop.
export default function DialogPanel({
	dialogRef,
	onBackdropClick,
	title,
	titleRef,
	leading,
	trailing,
	size = 'panel',
	mobileChrome,
	hideTitleOnMobile,
	hideHeader = false,
	contentScrolls = false,
	className: extraClassName,
	children,
}: DialogPanelProps) {
	const titleId = useId();
	const swipe = useSwipeDownToClose(dialogRef, hideHeader);
	const isCompact = size === 'compact';
	const close = () => dialogRef.current?.close();

	let className = styles.panel;
	if (isCompact) className += ` ${styles.compact}`;
	if (mobileChrome) className += ` ${styles.withMobileChrome}`;
	if (mobileChrome && hideTitleOnMobile) className += ` ${styles.titleHiddenOnMobile}`;
	if (contentScrolls) className += ` ${styles.contentScrolls}`;
	if (extraClassName) className += ` ${extraClassName}`;

	let header = null;
	if (!hideHeader) {
		header = (
			<div className={styles.header} {...(isCompact ? swipe : {})}>
				{leading}
				<h2 id={titleId} className={styles.title} ref={titleRef} tabIndex={-1}>
					{title}
				</h2>
				{trailing}
				<IconButton
					label="Close"
					icon={<XIcon size={18} weight="bold" aria-hidden="true" />}
					className={styles.closeButton}
					onClick={close}
				/>
			</div>
		);
	}

	return (
		<dialog
			ref={dialogRef}
			className={className}
			aria-labelledby={hideHeader ? undefined : titleId}
			aria-label={hideHeader ? title : undefined}
			onClick={onBackdropClick}
			{...(isCompact && hideHeader ? swipe : {})}
		>
			{mobileChrome && (
				<MobileBackRow {...mobileChrome.back} onBack={close} />
			)}
			<div className={styles.body}>
				{header}
				{children}
			</div>
			{mobileChrome?.actionBar}
		</dialog>
	);
}

const SWIPE_CLOSE_PX = 80;
// How far down the sheet a swipe can start, without a title row to start on.
const SWIPE_ZONE_PX = 72;

// Something between the touch and the sheet has been scrolled down, so a
// downward swipe there scrolls it back up rather than moving the sheet.
const isInScrolledContent = (target: EventTarget, sheet: HTMLElement) => {
	for (let el = target instanceof Element ? target : null; el && el !== sheet; el = el.parentElement) {
		if (el.scrollTop > 0) return true;
	}
	return false;
};

// Drags the sheet down with the finger, and closes it past SWIPE_CLOSE_PX.
// Only where it's a bottom sheet, below the app's one breakpoint. fromTop:
// on the whole sheet, but only from its top, so the content under that can
// still be scrolled.
function useSwipeDownToClose(dialogRef: RefObject<HTMLDialogElement | null>, fromTop: boolean) {
	const startY = useRef<number | null>(null);

	// The sheet follows the finger without its opening and closing
	// transition. Letting go hands it back, so it slides from where it was
	// let go: back into place, or off the screen as it closes.
	const setOffset = (px: number) => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (px > 0) {
			dialog.style.transition = 'none';
			dialog.style.translate = `0 ${px}px`;
		} else {
			dialog.style.transition = '';
			dialog.style.translate = '';
		}
	};

	return {
		onTouchStart: (e: TouchEvent) => {
			startY.current = null;
			const dialog = dialogRef.current;
			if (!dialog || !window.matchMedia('(max-width: 768px)').matches) return;
			const y = e.touches[0].clientY;
			if (fromTop && (y - dialog.getBoundingClientRect().top > SWIPE_ZONE_PX || isInScrolledContent(e.target, dialog))) return;
			startY.current = y;
		},
		onTouchMove: (e: TouchEvent) => {
			if (startY.current === null) return;
			setOffset(e.touches[0].clientY - startY.current);
		},
		onTouchEnd: (e: TouchEvent) => {
			if (startY.current === null) return;
			const distance = e.changedTouches[0].clientY - startY.current;
			startY.current = null;
			setOffset(0);
			if (distance > SWIPE_CLOSE_PX) dialogRef.current?.close();
		},
	};
}
