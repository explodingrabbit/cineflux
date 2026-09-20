'use client';

import { CheckCircle, GoogleLogo } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import Button from './Button';
import DialogPanel from './DialogPanel';
import FilmRow from './FilmRow';
import Spinner from './Spinner';
import styles from './WatchlistPanel.module.css';
import { useAuth } from '@/lib/cognito/client';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';

type WatchlistPanelProps = {
	isOpen: boolean;
	onClose: () => void;
	topOffset: number;
};

export default function WatchlistPanel({ isOpen, onClose }: WatchlistPanelProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { watchlist, removeFromWatchlist, isLoading } = useSyncedWatchlist();
	const auth = useAuth();

	const handleSignIn = () => {
		// The resulting auth state change is picked up by useSyncedWatchlist's
		// own effect, which handles the sync — same as a restored session.
		auth.signinPopup({ extraQueryParams: { identity_provider: "Google" }});
	};

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			ariaLabelledBy="watchlist-panel-title"
		>
			<h2 id="watchlist-panel-title" className={styles.title}>Watchlist</h2>
			<div className={styles.results}>
				{watchlist.length === 0 ? (
					<p className={styles.empty}>Films you add to your watchlist will show up here.</p>
				) : (
					<ul className={styles.list}>
						{watchlist.map(entry => (
							<li key={entry.filmId}>
								<FilmRow
									href={buildFilmPath(entry.filmId, entry.title)}
									posterPath={entry.posterPath}
									title={entry.title}
									year={entry.year}
									onClick={() => dialogRef.current?.close()}
									onRemove={() => removeFromWatchlist(entry.filmId)}
									removeLabel={`Remove ${entry.title} from watchlist`}
								/>
							</li>
						))}
					</ul>
				)}
			</div>
			{isLoading ? (
				<div className={styles.footer} aria-live="polite">
					<span className={styles.footerLoadingIcon}><Spinner /></span>
					<p className={styles.footerText}>Syncing…</p>
				</div>
			) : auth.isAuthenticated ? (
				<div className={styles.footer}>
					<CheckCircle size={18} weight="fill" className={styles.footerConfirmIcon} aria-hidden="true" />
					<p className={styles.footerConfirmText}>
						Saved to your account. {watchlist.length === 1
							? 'This film will'
							: `These ${watchlist.length} films will`} be here on any device.
					</p>
				</div>
			) : (
				<div className={styles.footer}>
					<p className={styles.footerText}>
						This list lives in this browser. Sign in to reach it from anywhere.
					</p>
					<Button
						size="sm"
						icon={<GoogleLogo size={14} weight="bold" aria-hidden="true" />}
						onClick={handleSignIn}
					>
						Continue with Google
					</Button>
				</div>
			)}
		</DialogPanel>
	);
}
