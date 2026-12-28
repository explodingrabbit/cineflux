'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import Button from './Button';
import DialogActions from './DialogActions';
import DialogPanel from './DialogPanel';
import InlineError from './InlineError';
import styles from './ConfirmDialog.module.css';

type ConfirmDialogProps = {
	title: string;
	message: string;
	confirmLabel: string;
	// For a confirm that deletes something.
	destructive?: boolean;
	// Rejects if it failed, which shows errorMessage and keeps the dialog open.
	onConfirm: () => Promise<void>;
	errorMessage: string;
	// Cancelled. On success the caller closes the dialog by unmounting it.
	onClose: () => void;
};

// Asks before an action that can't be undone. Open while it's mounted.
export default function ConfirmDialog({ title, message, confirmLabel, destructive, onConfirm, errorMessage, onClose }: ConfirmDialogProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(true, onClose, { unmountsOnClose: true });
	const [isBusy, setIsBusy] = useState(false);
	const [hasFailed, setHasFailed] = useState(false);

	// Once the action is under way it can't be cancelled.
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		const preventWhileBusy = (event: Event) => {
			if (isBusy) event.preventDefault();
		};
		dialog.addEventListener('cancel', preventWhileBusy);
		return () => dialog.removeEventListener('cancel', preventWhileBusy);
	}, [dialogRef, isBusy]);

	const handleBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
		if (!isBusy) handleBackdropClick(event);
	};

	const confirm = async () => {
		setIsBusy(true);
		setHasFailed(false);
		try {
			await onConfirm();
		} catch {
			setHasFailed(true);
		} finally {
			setIsBusy(false);
		}
	};

	return (
		<DialogPanel dialogRef={dialogRef} onBackdropClick={handleBackdrop} title={title} size="compact">
			<div className={styles.body}>
				<p className={styles.message}>{message}</p>
				{hasFailed && <InlineError>{errorMessage}</InlineError>}
				<DialogActions>
					<Button onClick={() => dialogRef.current?.close()} disabled={isBusy}>Cancel</Button>
					<Button destructive={destructive} commit={!destructive} onClick={confirm} disabled={isBusy} aria-busy={isBusy}>{confirmLabel}</Button>
				</DialogActions>
			</div>
		</DialogPanel>
	);
}
