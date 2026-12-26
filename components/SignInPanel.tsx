'use client';

import { useState } from 'react';
import GoogleSignInButton from './GoogleSignInButton';
import InlineError from './InlineError';
import styles from './SignInPanel.module.css';

// The header popover's content while signed out.
export default function SignInPanel({ onSignedIn }: { onSignedIn: () => void }) {
	const [hasFailed, setHasFailed] = useState(false);

	return (
		<div className={styles.panel}>
			<h2 className={styles.title}>Sign in</h2>
			<p className={styles.text}>Keep your watchlist on all your devices.</p>
			<div aria-live="polite">
				{hasFailed && <InlineError polite>Couldn’t sign you in. Try again.</InlineError>}
			</div>
			<GoogleSignInButton
				fullWidth
				onOutcome={outcome => {
					setHasFailed(outcome === 'failed');
					if (outcome === 'signedIn') onSignedIn();
				}}
			/>
		</div>
	);
}
