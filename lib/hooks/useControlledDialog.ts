'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { afterAnimations } from '../animations';
import { useLightDismissDialog } from './useLightDismissDialog';

/**
 * Drives a native <dialog> as a parent-controlled modal: showModal()/close()
 * synced from `isOpen` (the `open` attribute alone would open it
 * non-modally, losing the top-layer/::backdrop/focus-containment behavior),
 * and the dialog's own `close` event — fired by Escape, a light-dismiss
 * backdrop click, or a caller closing it directly (e.g. a result row
 * navigating away) — reported back via `onClose` as the single source of
 * truth for "this closed". Shared by every header-anchored modal panel
 * (search, watchlist, ...) so they stay identical in dismissal and keyboard
 * behavior. Safe to call even when the <dialog> isn't currently rendered
 * (e.g. a panel's inline variant) — the effects just no-op.
 *
 * `unmountsOnClose`: the caller drops the dialog once it's closed, so
 * `onClose` waits for its closing transition to finish, which unmounting
 * would cut short.
 */
export function useControlledDialog(isOpen: boolean, onClose: () => void, { unmountsOnClose = false } = {}) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const handleBackdropClick = useLightDismissDialog(dialogRef);

	// Closing in a layout effect runs it before any dialog's opening effect in
	// the same commit. When one dialog replaces another, the outgoing one then
	// hands focus back to the page before the incoming one records where to
	// return it, rather than to a control inside the dialog being closed.
	useLayoutEffect(() => {
		const dialog = dialogRef.current;
		if (dialog && !isOpen && dialog.open) dialog.close();
	}, [isOpen]);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (dialog && isOpen && !dialog.open) dialog.showModal();
	}, [isOpen]);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		const handleClose = () => {
			if (!unmountsOnClose) {
				onClose();
				return;
			}
			afterAnimations(dialog).then(() => {
				if (dialog.isConnected && !dialog.open) onClose();
			});
		};
		dialog.addEventListener('close', handleClose);
		return () => dialog.removeEventListener('close', handleClose);
	}, [onClose, unmountsOnClose]);

	return { dialogRef, handleBackdropClick };
}
