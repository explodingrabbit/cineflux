'use client';

import { GoogleLogo } from '@phosphor-icons/react';
import { useWatchlist } from '@/lib/watchlist';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import DialogPanel from './DialogPanel';
import FilmRow from './FilmRow';
import styles from './WatchlistPanel.module.css';

type WatchlistPanelProps = {
	isOpen: boolean;
	onClose: () => void;
	topOffset: number;
};

export default function WatchlistPanel({ isOpen, onClose, topOffset }: WatchlistPanelProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { watchlist, removeFromWatchlist } = useWatchlist();

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			topOffset={topOffset}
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
			<div className={styles.footer}>
				<p className={styles.footerText}>
					This list lives in this browser. Sign in to reach it from anywhere.
				</p>
				{/* Visual only — real sign-in isn't wired up yet (lib/supabase is unused). */}
				<button type="button" className={styles.footerButton}>
					<GoogleLogo size={14} weight="bold" aria-hidden="true" />
					Continue with Google
				</button>
			</div>
		</DialogPanel>
	);
}
