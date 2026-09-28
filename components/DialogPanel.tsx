'use client';

import { useId, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { X } from '@phosphor-icons/react';
import styles from './DialogPanel.module.css';

type DialogPanelProps = {
	dialogRef: RefObject<HTMLDialogElement | null>;
	onBackdropClick: (e: MouseEvent<HTMLDialogElement>) => void;
	title: string;
	// Escape hatch for a caller that needs to manage focus on the title
	// itself (e.g. a fallback focus-restore target).
	titleRef?: Ref<HTMLHeadingElement>;
	// e.g. a back button (WatchlistPanel's filters view), rendered before the title.
	leading?: ReactNode;
	// e.g. a "Reset all" action, rendered after the title, before the close button.
	trailing?: ReactNode;
	children: ReactNode;
};

// Header-anchored, top-sheet modal shell shared by every panel driven by
// useControlledDialog (search, watchlist, ...) — styling only. The caller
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
	children,
}: DialogPanelProps) {
	const titleId = useId();
	return (
		<dialog
			ref={dialogRef}
			className={styles.panel}
			aria-labelledby={titleId}
			onClick={onBackdropClick}
		>
			<div className={styles.header}>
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
					<X size={18} weight="bold" aria-hidden="true" />
				</button>
			</div>
			{children}
		</dialog>
	);
}
