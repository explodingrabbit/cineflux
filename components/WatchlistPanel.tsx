'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle, GoogleLogo, X } from '@phosphor-icons/react';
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

// A film marked watched stays visible in the queue for this long (with an
// Undo affordance in place of its usual actions) before it actually moves to
// the collapsed Watched section — the panel is small and accidental clicks
// are easy, so it shouldn't vanish the instant it's tapped.
const UNDO_WINDOW_MS = 4000;

export default function WatchlistPanel({ isOpen, onClose }: WatchlistPanelProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { watchlist, removeFromWatchlist, markWatched, markUnwatched, isLoading } = useSyncedWatchlist();
	const auth = useAuth();

	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());
	const pendingTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
	// Set right before an interaction that removes a row a screen reader/
	// keyboard user might have had focus inside — checked on the next render
	// so focus that would otherwise fall back to <body> lands somewhere
	// sensible instead. Harmless (a no-op) when focus wasn't actually there.
	const pendingFocusRestore = useRef(false);
	const justMarkedFilmId = useRef<number | null>(null);
	const justUndoneFilmId = useRef<number | null>(null);
	const queueListRef = useRef<HTMLUListElement>(null);
	const watchedSummaryRef = useRef<HTMLElement>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		const timers = pendingTimers.current;
		return () => timers.forEach(timer => clearTimeout(timer));
	}, []);

	useEffect(() => {
		if (!pendingFocusRestore.current) return;
		pendingFocusRestore.current = false;
		if (document.activeElement !== document.body) return;
		const target =
			queueListRef.current?.querySelector<HTMLElement>('li a, li button') ??
			watchedSummaryRef.current ??
			titleRef.current;
		target?.focus();
	});

	const handleMarkWatched = (filmId: number) => {
		markWatched(filmId);
		justMarkedFilmId.current = filmId;
		setPendingWatchedIds(prev => new Set(prev).add(filmId));

		const timer = setTimeout(() => {
			pendingTimers.current.delete(filmId);
			pendingFocusRestore.current = true;
			setPendingWatchedIds(prev => {
				const next = new Set(prev);
				next.delete(filmId);
				return next;
			});
		}, UNDO_WINDOW_MS);
		pendingTimers.current.set(filmId, timer);
	};

	const handleUndoWatched = (filmId: number) => {
		const timer = pendingTimers.current.get(filmId);
		if (timer) {
			clearTimeout(timer);
			pendingTimers.current.delete(filmId);
		}
		justUndoneFilmId.current = filmId;
		setPendingWatchedIds(prev => {
			const next = new Set(prev);
			next.delete(filmId);
			return next;
		});
		markUnwatched(filmId);
	};

	const handleMarkUnwatched = (filmId: number) => {
		pendingFocusRestore.current = true;
		markUnwatched(filmId);
	};

	const handleSignIn = () => {
		// The resulting auth state change is picked up by useSyncedWatchlist's
		// own effect, which handles the sync — same as a restored session.
		auth.signinPopup({ extraQueryParams: { identity_provider: "Google" }});
	};

	const queue = watchlist.filter(entry => !entry.watchedAt || pendingWatchedIds.has(entry.filmId));
	const watched = watchlist
		.filter(entry => entry.watchedAt && !pendingWatchedIds.has(entry.filmId))
		.sort((a, b) => b.watchedAt!.localeCompare(a.watchedAt!));

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			ariaLabelledBy="watchlist-panel-title"
		>
			<h2 id="watchlist-panel-title" className={styles.title} ref={titleRef} tabIndex={-1}>Watchlist</h2>
			<div className={styles.results}>
				{queue.length === 0 && watched.length === 0 ? (
					<p className={styles.empty}>Films you add to your watchlist will show up here.</p>
				) : (
					<>
						{queue.length === 0 ? (
							<p className={styles.empty}>Everything on your watchlist is marked watched.</p>
						) : (
							<ul className={styles.list} ref={queueListRef}>
								{queue.map(entry => {
									const isPending = pendingWatchedIds.has(entry.filmId);
									return (
										<li key={entry.filmId}>
											{isPending ? (
												<div className={styles.pendingRow}>
													<span className={styles.pendingText}>Marked &ldquo;{entry.title}&rdquo; as watched</span>
													<button
														type="button"
														className={styles.undoButton}
														ref={el => {
															if (el && justMarkedFilmId.current === entry.filmId) {
																el.focus();
																justMarkedFilmId.current = null;
															}
														}}
														onClick={() => handleUndoWatched(entry.filmId)}
													>
														Undo
													</button>
												</div>
											) : (
												<FilmRow
													href={buildFilmPath(entry.filmId, entry.title)}
													posterPath={entry.posterPath}
													title={entry.title}
													year={entry.year}
													status="toWatch"
													onClick={() => dialogRef.current?.close()}
													actions={[
														{
															icon: <Check size={14} weight="regular" aria-hidden="true" />,
															label: `Mark ${entry.title} as watched`,
															onClick: () => handleMarkWatched(entry.filmId),
															ref: el => {
																if (el && justUndoneFilmId.current === entry.filmId) {
																	el.focus();
																	justUndoneFilmId.current = null;
																}
															},
														},
														{
															icon: <X size={12} weight="bold" aria-hidden="true" />,
															label: `Remove ${entry.title} from watchlist`,
															onClick: () => removeFromWatchlist(entry.filmId),
														},
													]}
												/>
											)}
										</li>
									);
								})}
							</ul>
						)}
						{watched.length > 0 && (
							<details className={styles.watchedSection}>
								<summary className={styles.watchedSummary} ref={watchedSummaryRef} tabIndex={-1}>
									Watched ({watched.length})
								</summary>
								<ul className={styles.list}>
									{watched.map(entry => (
										<li key={entry.filmId}>
											<FilmRow
												href={buildFilmPath(entry.filmId, entry.title)}
												posterPath={entry.posterPath}
												title={entry.title}
												year={entry.year}
												status="watched"
												onClick={() => dialogRef.current?.close()}
												actions={[
													{
														icon: <Check size={14} weight="fill" aria-hidden="true" />,
														label: `Mark ${entry.title} as unwatched`,
														pressed: true,
														onClick: () => handleMarkUnwatched(entry.filmId),
													},
													{
														icon: <X size={12} weight="bold" aria-hidden="true" />,
														label: `Remove ${entry.title} from watchlist`,
														onClick: () => removeFromWatchlist(entry.filmId),
													},
												]}
											/>
										</li>
									))}
								</ul>
							</details>
						)}
					</>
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
