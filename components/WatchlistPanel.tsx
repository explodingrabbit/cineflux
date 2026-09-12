'use client';

import { useWatchlist } from '@/lib/watchlist';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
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
		<dialog
			ref={dialogRef}
			className={styles.panel}
			style={{ top: topOffset }}
			aria-labelledby="watchlist-panel-title"
			onClick={handleBackdropClick}
		>
			<h2 id="watchlist-panel-title" className={styles.title}>Watchlist</h2>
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
		</dialog>
	);
}
