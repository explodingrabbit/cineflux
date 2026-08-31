'use client';

import type { MouseEvent, RefObject } from 'react';

/**
 * Native <dialog> doesn't light-dismiss on backdrop click by default — the
 * standard recipe is a geometry check in the dialog's own click handler,
 * since a ::backdrop click still dispatches with the dialog as the
 * effective target. Returns an onClick handler for the dialog element
 * itself.
 */
export function useLightDismissDialog(dialogRef: RefObject<HTMLDialogElement | null>) {
	return (e: MouseEvent<HTMLDialogElement>) => {
		const rect = dialogRef.current?.getBoundingClientRect();
		if (!rect) return;
		const inside =
			e.clientX >= rect.left && e.clientX <= rect.right &&
			e.clientY >= rect.top && e.clientY <= rect.bottom;
		if (!inside) dialogRef.current?.close();
	};
}
