'use client';

import type { MouseEvent, ReactNode, RefObject } from 'react';
import styles from './DialogPanel.module.css';

type DialogPanelProps = {
	dialogRef: RefObject<HTMLDialogElement | null>;
	onBackdropClick: (e: MouseEvent<HTMLDialogElement>) => void;
	topOffset?: number;
	ariaLabel?: string;
	ariaLabelledBy?: string;
	children: ReactNode;
};

// Header-anchored, top-sheet modal shell shared by every panel driven by
// useControlledDialog (search, watchlist, ...) — styling only. The caller
// still owns the dialog's open/close wiring and body content.
export default function DialogPanel({
	dialogRef,
	onBackdropClick,
	topOffset = 0,
	ariaLabel,
	ariaLabelledBy,
	children,
}: DialogPanelProps) {
	return (
		<dialog
			ref={dialogRef}
			className={styles.panel}
			style={{ top: topOffset }}
			aria-label={ariaLabel}
			aria-labelledby={ariaLabelledBy}
			onClick={onBackdropClick}
		>
			{children}
		</dialog>
	);
}
