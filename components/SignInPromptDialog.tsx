'use client';

import { useState } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { hasOpenHistoryLayer, useHistoryLayer } from '@/lib/hooks/useHistoryLayer';
import Button from './Button';
import DialogPanel from './DialogPanel';
import GoogleSignInButton from './GoogleSignInButton';
import InlineError from './InlineError';
import styles from './SignInPromptDialog.module.css';

export type SignInPromptProps = {
	title: string;
	message: string;
	onSignedIn: () => void;
	// Dismissed, or closed after signing in. Fired after onSignedIn then.
	onClose: () => void;
};

// Asks the visitor to sign in before an action that needs an account. Open
// while it's mounted.
export default function SignInPromptDialog({ title, message, onSignedIn, onClose }: SignInPromptProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(true, onClose, { unmountsOnClose: true });
	const [hasFailed, setHasFailed] = useState(false);
	// Over a layer with a history entry, such as a film preview, Back closes
	// this first rather than the layer under it.
	const [isOverLayer] = useState(hasOpenHistoryLayer);
	useHistoryLayer(true, () => dialogRef.current?.close(), isOverLayer);

	return (
		<DialogPanel dialogRef={dialogRef} onBackdropClick={handleBackdropClick} title={title} size="compact">
			<div className={styles.body}>
				<p className={styles.message}>{message}</p>
				<div aria-live="polite">
					{hasFailed && <InlineError polite>Couldn’t sign you in. Try again.</InlineError>}
				</div>
				<div className={styles.actions}>
					<span className={styles.notNow}>
						<Button onClick={() => dialogRef.current?.close()}>Not now</Button>
					</span>
					<span className={styles.google}>
						<GoogleSignInButton
							fullWidth
							onOutcome={outcome => {
								setHasFailed(outcome === 'failed');
								if (outcome !== 'signedIn') return;
								onSignedIn();
								dialogRef.current?.close();
							}}
						/>
					</span>
				</div>
			</div>
		</DialogPanel>
	);
}
