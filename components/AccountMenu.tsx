'use client';

import type { ReactNode } from 'react';
import { CheckCircleIcon, SignOutIcon } from '@phosphor-icons/react';
import { useAuth } from '@/lib/cognito/client';
import { useWatchlist } from '@/lib/watchlist';
import { useIsSyncing } from '@/lib/watchlist/signInSync';
import Button from './Button';
import Spinner from './Spinner';
import styles from './AccountMenu.module.css';

// The header popover's content while signed in. Plain content, not a
// role="menu": it holds text as well as buttons.
export default function AccountMenu({ email }: { email: string }) {
	const auth = useAuth();
	const { watchlist } = useWatchlist();
	const isSyncing = useIsSyncing();

	let syncStatus: ReactNode;
	if (isSyncing) {
		syncStatus = (
			<>
				<Spinner />
				Syncing…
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
				<Button size="sm" fullWidth icon={<SignOutIcon size={16} weight="bold" aria-hidden="true" />} onClick={() => auth.signOut()}>
					Sign out
				</Button>
				<p className={styles.note}>Your watchlist stays in your account. It will be cleared from this browser.</p>
			</div>
		</div>
	);
}
