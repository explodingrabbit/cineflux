'use client';

import { useState, type ReactNode } from 'react';
import { CheckCircleIcon, SignOutIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useAuth } from '@/lib/cognito/client';
import { useWatchlist } from '@/lib/watchlist';
import { syncWatchlistOnSignIn, useIsSyncing, useLastSyncResult } from '@/lib/watchlist/signInSync';
import Button from './Button';
import ConfirmDialog from './ConfirmDialog';
import Spinner from './Spinner';
import styles from './AccountMenu.module.css';

// The header popover's content while signed in. Plain content, not a
// role="menu": it holds text as well as buttons.
export default function AccountMenu({ email }: { email: string }) {
	const auth = useAuth();
	const { watchlist } = useWatchlist();
	const isSyncing = useIsSyncing();
	const lastSyncResult = useLastSyncResult();
	const [isSigningOut, setIsSigningOut] = useState(false);
	const [isConfirming, setIsConfirming] = useState(false);

	// Signing out clears the watchlist from this browser, so it first makes
	// sure the account has every change, and asks before losing any.
	const signOut = async () => {
		const accessToken = auth.user?.access_token;
		setIsSigningOut(true);
		let synced = false;
		if (accessToken) synced = await syncWatchlistOnSignIn(accessToken, { force: true });
		if (synced) {
			try {
				await auth.signOut();
				return;
			} catch {
				// Signed in still: offered again below.
			}
		}
		setIsSigningOut(false);
		setIsConfirming(true);
	};

	let syncStatus: ReactNode;
	if (isSyncing || lastSyncResult === undefined) {
		syncStatus = (
			<>
				<Spinner />
				Syncing…
			</>
		);
	} else if (lastSyncResult === 'failed') {
		syncStatus = (
			<>
				<WarningCircleIcon size={16} weight="fill" className={styles.failedIcon} aria-hidden="true" />
				Couldn’t sync your watchlist.
			</>
		);
	} else {
		syncStatus = (
			<>
				<CheckCircleIcon size={16} weight="fill" className={styles.syncedIcon} aria-hidden="true" />
				{watchlist.length} film{watchlist.length === 1 ? '' : 's'} synced
			</>
		);
	}

	return (
		<div className={styles.menu}>
			<div>
				<p className={styles.eyebrow}>Signed in as</p>
				<p className={styles.email} title={email}>{email}</p>
			</div>
			<p className={styles.syncStatus} aria-live="polite">{syncStatus}</p>
			<div className={styles.signOut}>
				<Button
					size="sm"
					fullWidth
					icon={<SignOutIcon size={16} weight="bold" aria-hidden="true" />}
					onClick={signOut}
					disabled={isSigningOut}
					aria-busy={isSigningOut}
				>
					{isSigningOut ? 'Signing out…' : 'Sign out'}
				</Button>
				<p className={styles.note}>Your watchlist stays in your account. It will be cleared from this browser.</p>
			</div>
			{isConfirming && (
				<ConfirmDialog
					title="Sign out without syncing?"
					message="Your latest changes couldn’t be saved to your account. Signing out will remove them from this browser."
					confirmLabel="Sign out"
					destructive
					onConfirm={() => auth.signOut()}
					errorMessage="Couldn’t sign out. Try again."
					onClose={() => setIsConfirming(false)}
				/>
			)}
		</div>
	);
}
