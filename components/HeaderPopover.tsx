'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useClosingTransition } from '@/lib/hooks/useClosingTransition';
import styles from './HeaderPopover.module.css';

type HeaderPopoverProps = {
	id: string;
	label: string;
	// The button that opens it. A press on it is left to its own handler.
	anchorRef: RefObject<HTMLElement | null>;
	// returnFocus: focus was inside the popover, so should go back to the
	// anchor rather than be lost.
	onClose: (returnFocus: boolean) => void;
	// Closed, and playing its closing transition, after which it calls
	// onClosed. It ignores the page meanwhile, and is inert.
	isClosing?: boolean;
	onClosed?: () => void;
	children: ReactNode;
};

// A small non-modal panel under a header button, right-aligned to it. Open
// while it's mounted and not closing; Escape and a press outside it close
// it.
export default function HeaderPopover({ id, label, anchorRef, onClose, isClosing = false, onClosed, children }: HeaderPopoverProps) {
	const popoverRef = useRef<HTMLDivElement>(null);
	const closingProps = useClosingTransition(popoverRef, isClosing, onClosed);

	useEffect(() => {
		if (isClosing) return;
		const isInside = (target: EventTarget | null) =>
			target instanceof Node && (popoverRef.current?.contains(target) || anchorRef.current?.contains(target));
		const hasFocusInside = () => popoverRef.current?.contains(document.activeElement) ?? false;

		const handlePointerDown = (event: PointerEvent) => {
			if (!isInside(event.target)) onClose(hasFocusInside());
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			// A modal dialog opened from inside the popover takes its own Escape.
			if (event.target instanceof Element && event.target.closest('dialog')) return;
			onClose(true);
		};
		document.addEventListener('pointerdown', handlePointerDown);
		document.addEventListener('keydown', handleKeyDown);
		return () => {
			document.removeEventListener('pointerdown', handlePointerDown);
			document.removeEventListener('keydown', handleKeyDown);
		};
	}, [anchorRef, onClose, isClosing]);

	return (
		<div
			id={id}
			ref={popoverRef}
			className={styles.popover}
			role="dialog"
			aria-label={label}
			{...closingProps}
		>
			{children}
		</div>
	);
}
