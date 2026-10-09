'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle, CompassIcon, GoogleLogo, X } from '@phosphor-icons/react';
import Link from 'next/link';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePendingWatched } from '@/lib/hooks/usePendingWatched';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { useWatchlistPanel } from '@/lib/hooks/useWatchlistPanel';
import Button from './Button';
import CollapsibleSection from './CollapsibleSection';
import DialogPanel from './DialogPanel';
import FilmRow from './FilmRow';
import Spinner from './Spinner';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistPanel.module.css';
import { useAuth } from '@/lib/cognito/client';
import { EMPTY_MOOD_FILTER, QUEUE_SORT_OPTIONS, formatRelativeAddedAt, formatRuntime, type QueueSortMode, type WatchlistEntry } from '@/lib/watchlist';
import { deriveWatchlistQueue } from '@/lib/watchlist/queue';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';

// "Best match" ranks by mood/genre match strength — this panel doesn't
// filter by either (see the "What to watch?" link below instead), so there's
// nothing for it to rank against here.
const SORT_OPTIONS = QUEUE_SORT_OPTIONS.filter(option => option.id !== 'best');

export default function WatchlistPanel() {
	const { isOpen, close: onClose } = useWatchlistPanel();
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { watchlist, removeFromWatchlist, markWatched, markUnwatched, isLoading } = useSyncedWatchlist();
	const auth = useAuth();

	const [searchQuery, setSearchQuery] = useState('');
	// The input itself stays bound to the raw, instant value above so typing
	// never feels laggy — only the actual filtering/highlighting/scroll-reset
	// below reacts to the debounced value, so a fast typist doesn't re-filter
	// (and jump the scroll position) on every keystroke.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
	const [sortMode, setSortMode] = useState<QueueSortMode>('added');
	// Set right before an interaction that removes a row a screen reader/
	// keyboard user might have had focus inside — checked on the next render
	// so focus that would otherwise fall back to <body> lands somewhere
	// sensible instead. Harmless (a no-op) when focus wasn't actually there.
	// Shared with usePendingWatched below, which also sets it once a pending
	// mark's undo window expires and its row disappears from the queue.
	const pendingFocusRestore = useRef(false);
	const {
		pendingWatchedIds,
		justMarkedFilmId,
		justUndoneFilmId,
		markWatched: handleMarkWatched,
		undoWatched: handleUndoWatched,
	} = usePendingWatched(markWatched, markUnwatched, pendingFocusRestore);
	const queueListRef = useRef<HTMLDivElement>(null);
	const watchedSummaryRef = useRef<HTMLElement>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);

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

	const handleMarkUnwatched = (filmId: number) => {
		pendingFocusRestore.current = true;
		markUnwatched(filmId);
	};

	const handleSignIn = () => {
		// The resulting auth state change is picked up by useSyncedWatchlist's
		// own effect, which handles the sync — same as a restored session.
		auth.signinPopup({ extraQueryParams: { identity_provider: "Google" }});
	};

	// No mood/genre/provider filtering here — that lives on the returning-
	// user landing page now (see the "What to watch?" link below). This
	// panel only ever searches and sorts the whole watchlist.
	const { queueBeforeSearch, watched, queue } = deriveWatchlistQueue(
		watchlist, EMPTY_MOOD_FILTER, [], debouncedSearchQuery, sortMode, pendingWatchedIds
	);

	// Edge fade on .results hints there's more to scroll to — same mask-image
	// pattern as PathSection's horizontal strip, just toggled on scrollTop/
	// scrollHeight instead of scrollLeft/scrollWidth.
	const { ref: resultsRef, atStart: resultsAtStart, atEnd: resultsAtEnd } = useScrollEdges<HTMLDivElement>('y');

	useEffect(() => {
		resultsRef.current?.scrollTo(0, 0);
	}, [debouncedSearchQuery, sortMode, resultsRef]);

	const renderQueueRow = (entry: WatchlistEntry) => {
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
						highlightQuery={debouncedSearchQuery}
						meta={
							sortMode === 'added'
								? formatRelativeAddedAt(entry.addedAt)
								: sortMode === 'runtimeDesc' || sortMode === 'runtimeAsc'
									? (typeof entry.runtime === 'number' ? formatRuntime(entry.runtime) : undefined)
									: undefined
						}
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
	};

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title="Watchlist"
			titleRef={titleRef}
		>
			<div className={styles.controls}>
				<Link href="/" className={styles.whatToWatch} onClick={() => dialogRef.current?.close()}>
					<CompassIcon size={16} weight="regular" aria-hidden="true" />
					What to watch?
				</Link>
			</div>
			{watchlist.length > 0 && (
				<div className={styles.toolbarWrapper}>
					<WatchlistSearchSortBar
						searchQuery={searchQuery}
						onSearchChange={setSearchQuery}
						queueBeforeSearchCount={queueBeforeSearch.length}
						matchCount={queue.length}
						totalCount={watchlist.length}
						sortMode={sortMode}
						onSortChange={setSortMode}
						sortOptions={SORT_OPTIONS}
					/>
				</div>
			)}
			<div className={styles.results} ref={resultsRef} data-at-start={resultsAtStart} data-at-end={resultsAtEnd}>
				{watchlist.length === 0 ? (
					<p className={styles.empty}>Films you add to your watchlist will show up here.</p>
				) : (
					<>
						{queueBeforeSearch.length === 0 ? (
							<p className={styles.empty}>Everything on your watchlist is marked watched.</p>
						) : queue.length === 0 ? (
							<p className={styles.empty}>
								No films match &ldquo;{debouncedSearchQuery}&rdquo;.{' '}
								<button type="button" className={styles.showAllButton} onClick={() => setSearchQuery('')}>
									Clear search
								</button>
							</p>
						) : (
							<div ref={queueListRef}>
								<ul className={styles.list}>{queue.map(renderQueueRow)}</ul>
							</div>
						)}
						{watched.length > 0 && (
							<CollapsibleSection
								label="Watched"
								count={watched.length}
								summaryRef={watchedSummaryRef}
								summaryTabIndex={-1}
							>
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
							</CollapsibleSection>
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
						{watchlist.length} film{watchlist.length === 1 ? '' : 's'} synced to your account.
					</p>
				</div>
			) : (
				<div className={styles.footer}>
					<p className={styles.footerText}>
						This list lives in this browser. Sign in to reach it from anywhere.
					</p>
					<Button
						size="sm"
						commit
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
