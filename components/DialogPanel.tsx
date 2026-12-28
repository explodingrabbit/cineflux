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
	children,
}: DialogPanelProps) {
	const titleId = useId();
	const swipe = useSwipeDownToClose(dialogRef);
	const isCompact = size === 'compact';
	const close = () => dialogRef.current?.close();

	let className = styles.panel;
	if (isCompact) className += ` ${styles.compact}`;
	if (mobileChrome) className += ` ${styles.withMobileChrome}`;
	if (mobileChrome && hideTitleOnMobile) className += ` ${styles.titleHiddenOnMobile}`;

	return (
		<dialog
			ref={dialogRef}
			className={className}
			aria-labelledby={titleId}
			onClick={onBackdropClick}
		>
			{mobileChrome && (
				<MobileBackRow {...mobileChrome.back} onBack={close} />
			)}
			<div className={styles.body}>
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
				{children}
			</div>
			{mobileChrome?.actionBar}
		</dialog>
	);
}

const SWIPE_CLOSE_PX = 80;

// Drags the sheet down with the finger, and closes it past SWIPE_CLOSE_PX.
// Only where it's a bottom sheet, below the app's one breakpoint.
function useSwipeDownToClose(dialogRef: RefObject<HTMLDialogElement | null>) {
	const startY = useRef<number | null>(null);

	const setOffset = (px: number) => {
		const dialog = dialogRef.current;
		if (dialog) dialog.style.translate = px > 0 ? `0 ${px}px` : '';
	};

	return {
		onTouchStart: (e: TouchEvent) => {
			startY.current = window.matchMedia('(max-width: 768px)').matches ? e.touches[0].clientY : null;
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
