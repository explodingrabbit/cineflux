'use client';

import { useId, useRef, type MouseEvent, type ReactNode, type Ref, type RefObject, type TouchEvent } from 'react';
import { XIcon } from '@phosphor-icons/react';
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
	children: ReactNode;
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
	children,
}: DialogPanelProps) {
	const titleId = useId();
	const swipe = useSwipeDownToClose(dialogRef);
	const isCompact = size === 'compact';
	return (
		<dialog
			ref={dialogRef}
			className={`${styles.panel} ${isCompact ? styles.compact : ''}`}
			aria-labelledby={titleId}
			onClick={onBackdropClick}
		>
			<div className={styles.header} {...(isCompact ? swipe : {})}>
				{leading}
				<h2 id={titleId} className={styles.title} ref={titleRef} tabIndex={-1}>
					{title}
				</h2>
				{trailing}
				<button
					type="button"
					className={styles.closeButton}
					aria-label="Close"
					onClick={() => dialogRef.current?.close()}
				>
					<XIcon size={18} weight="bold" aria-hidden="true" />
				</button>
			</div>
			{children}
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
