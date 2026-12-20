'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CheckCircle, CompassIcon, EyeIcon, GoogleLogo, X } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { closeHeaderSheet, useHeaderSheet, useHeaderSheetLink } from '@/lib/hooks/useHeaderSheet';
import Button from './Button';
import FilterChipTabs from './FilterChipTabs';
import DialogPanel, { type DialogMobileChrome } from './DialogPanel';
import FilmRow from './FilmRow';
import Spinner from './Spinner';
import TextButton from './TextButton';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistPanel.module.css';
import { useAuth } from '@/lib/cognito/client';
import {
	QUEUE_SORT_OPTIONS_WITHOUT_BEST,
	compareByQueueSort,
	formatRelativeDate,
	formatRuntime,
	matchesSearchQuery,
	statusAfterEye,
	watchStatusOf,
	type QueueSortMode,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';

// This panel doesn't filter by mood or genre, so "Best match" has nothing to
// rank against here.
// No shuffle: this is the list to manage, not to pick from.
const SORT_OPTIONS = QUEUE_SORT_OPTIONS_WITHOUT_BEST.filter(option => option.id !== 'shuffled');

// In the Watched chip the 'added' sorts order by, and rows show, the watched
// date instead, so their labels have to say so: rows carry no date prefix.
const WATCHED_SORT_LABELS: Partial<Record<QueueSortMode, string>> = {
	added: 'Recently watched',
	addedAsc: 'First watched',
};
const WATCHED_SORT_OPTIONS = SORT_OPTIONS.map(option => {
	const label = WATCHED_SORT_LABELS[option.id];
	return label ? { ...option, label } : option;
});

const isDateSort = (mode: QueueSortMode) => mode === 'added' || mode === 'addedAsc';

type PanelView = 'unwatched' | 'watched';

const VIEW_LABELS: Record<PanelView, string> = { unwatched: 'Unwatched', watched: 'Watched' };

const isInView = (entry: WatchlistEntry, view: PanelView) => Boolean(entry.watchedAt) === (view === 'watched');

const dateInView = (entry: WatchlistEntry, view: PanelView) =>
	view === 'watched' && entry.watchedAt ? entry.watchedAt : entry.addedAt;

export default function WatchlistPanel({ mobileChrome }: { mobileChrome?: DialogMobileChrome }) {
	const isOpen = useHeaderSheet().open === 'watchlist';
	const onClose = useCallback(() => closeHeaderSheet('watchlist'), []);
	const sheetLink = useHeaderSheetLink();
	const handleLinkClick = () => {
		sheetLink.onClick();
		dialogRef.current?.close();
	};
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { watchlist, removeFromWatchlist, markWatched, setWatchStatus, isLoading } = useSyncedWatchlist();
	const auth = useAuth();

	const [searchQuery, setSearchQuery] = useState('');
	// The input itself stays bound to the raw, instant value above so typing
	// never feels laggy — only the actual filtering/highlighting/scroll-reset
	// below reacts to the debounced value, so a fast typist doesn't re-filter
	// (and jump the scroll position) on every keystroke.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
	const [sortMode, setSortMode] = useState<QueueSortMode>('added');
	const [view, setView] = useState<PanelView>('unwatched');
	// Set right before an interaction that removes a row a screen reader/
	// keyboard user might have had focus inside — checked on the next render
	// so focus that would otherwise fall back to <body> lands somewhere
	// sensible instead. Harmless (a no-op) when focus wasn't actually there.
	// Holds the removed row's index, so focus moves to the row that took its
	// place: focusing the first row instead would scroll the list to the top.
	const pendingFocusRestore = useRef<number | null>(null);
	const queueListRef = useRef<HTMLDivElement>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const tabsId = useId();
	const tabIds: Record<PanelView, string> = { unwatched: `${tabsId}-unwatched`, watched: `${tabsId}-watched` };
	const resultsId = `${tabsId}-results`;

	useEffect(() => {
		const index = pendingFocusRestore.current;
		if (index === null) return;
		pendingFocusRestore.current = null;
		if (document.activeElement !== document.body) return;
		const rows = queueListRef.current?.querySelectorAll('li');
		const row = rows?.[Math.min(index, rows.length - 1)];
		const target = row?.querySelector<HTMLElement>('a, button') ?? titleRef.current;
		target?.focus();
	});

	const withFocusRestore = (entry: WatchlistEntry, action: () => void) => {
		pendingFocusRestore.current = queue.indexOf(entry);
		action();
	};

	const handleMarkUnwatched = (entry: WatchlistEntry) =>
		withFocusRestore(entry, () => setWatchStatus(entry.filmId, statusAfterEye(watchStatusOf(entry)), () => entry));

	const handleSignIn = () => {
		// The resulting auth state change is picked up by useSyncedWatchlist's
		// own effect, which handles the sync — same as a restored session.
		auth.signinPopup({ extraQueryParams: { identity_provider: "Google" }});
	};

	const watchedCount = watchlist.filter(entry => isInView(entry, 'watched')).length;
	const viewCount = view === 'watched' ? watchedCount : watchlist.length - watchedCount;
	const otherView: PanelView = view === 'watched' ? 'unwatched' : 'watched';

	// No mood/genre/provider filtering here — that's the landing page's job.
	// This panel is the watchlist split into unwatched and watched films,
	// searched and sorted.
	//
	// Only while open: a closed <dialog> is still in the DOM, so every film's
	// row would otherwise stay mounted (and re-sorted on every watchlist
	// change) on every page.
	let compareEntries: (a: WatchlistEntry, b: WatchlistEntry) => number;
	if (sortMode === 'added') {
		compareEntries = (a, b) => dateInView(b, view).localeCompare(dateInView(a, view));
	} else if (sortMode === 'addedAsc') {
		compareEntries = (a, b) => dateInView(a, view).localeCompare(dateInView(b, view));
	} else {
		// sortMode is never 'best' or 'shuffled' here — SORT_OPTIONS above
		// excludes them, so nothing can ever set them — but the state itself is
		// typed as the full QueueSortMode to match WatchlistSearchSortBar's own
		// prop type.
		compareEntries = compareByQueueSort(sortMode as Exclude<QueueSortMode, 'best' | 'shuffled'>);
	}

	// The results only become the tabs' panel while the tabs are shown: an
	// empty watchlist has none.
	let resultsTabpanelProps = {};
	if (watchlist.length > 0) {
		resultsTabpanelProps = { role: 'tabpanel', 'aria-labelledby': tabIds[view] };
	}

	let sortOptions = SORT_OPTIONS;
	if (view === 'watched') {
		sortOptions = WATCHED_SORT_OPTIONS;
	}

	const queue = isOpen
		? watchlist
			.filter(entry => isInView(entry, view) && matchesSearchQuery(entry, debouncedSearchQuery))
			.sort(compareEntries)
		: [];

	// Search covers both chips, so a miss on this one can point at the other.
	const otherViewMatchCount = isOpen && queue.length === 0 && debouncedSearchQuery.trim()
		? watchlist.filter(entry => isInView(entry, otherView) && matchesSearchQuery(entry, debouncedSearchQuery)).length
		: 0;

	// Edge fade on .results hints there's more to scroll to.
	const { ref: resultsRef, atStart: resultsAtStart, atEnd: resultsAtEnd } = useScrollEdges<HTMLDivElement>('y');

	useEffect(() => {
		resultsRef.current?.scrollTo(0, 0);
	}, [debouncedSearchQuery, sortMode, view, resultsRef]);

	// The rows unmount on close, so reopening would otherwise always start at
	// the top. Tracked from scroll events rather than read on close, since a
	// closed dialog has no layout to read it from. Restored in an effect
	// rather than a layout effect, so it runs after the dialog's own effect
	// has shown it: a hidden element can't be scrolled.
	const resultsScrollTop = useRef(0);
	useEffect(() => {
		if (isOpen) resultsRef.current?.scrollTo(0, resultsScrollTop.current);
	}, [isOpen, resultsRef]);

	const renderQueueRow = (entry: WatchlistEntry) => {
		const isWatched = Boolean(entry.watchedAt);
		return (
			<li key={entry.filmId}>
				<FilmRow
					href={buildFilmPath(entry.filmId, entry.title)}
					posterPath={entry.posterPath}
					title={entry.title}
					year={entry.year}
					status={isWatched ? 'watched' : undefined}
					highlightQuery={debouncedSearchQuery}
					meta={
						isDateSort(sortMode)
							? formatRelativeDate(dateInView(entry, view))
							: sortMode === 'runtimeDesc' || sortMode === 'runtimeAsc'
								? (typeof entry.runtime === 'number' ? formatRuntime(entry.runtime) : undefined)
								: undefined
					}
					onClick={handleLinkClick}
					replace={sheetLink.replace}
					actions={
						isWatched
							? [
								{
									icon: <EyeIcon size={14} weight="fill" aria-hidden="true" />,
									label: `Mark ${entry.title} as unwatched`,
									pressed: true,
									onClick: () => handleMarkUnwatched(entry),
								},
								{
									icon: <X size={12} weight="bold" aria-hidden="true" />,
									label: `Remove ${entry.title} from watchlist`,
									onClick: () => withFocusRestore(entry, () => removeFromWatchlist(entry.filmId)),
								},
							]
							: [
								{
									icon: <EyeIcon size={14} weight="regular" aria-hidden="true" />,
									label: `Mark ${entry.title} as watched`,
									onClick: () => withFocusRestore(entry, () => markWatched(entry.filmId)),
								},
								{
									icon: <X size={12} weight="bold" aria-hidden="true" />,
									label: `Remove ${entry.title} from watchlist`,
									onClick: () => withFocusRestore(entry, () => removeFromWatchlist(entry.filmId)),
								},
							]
					}
				/>
			</li>
		);
	};

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title="Watchlist"
			titleRef={titleRef}
			mobileChrome={mobileChrome}
			trailing={watchlist.length > 0 ? (
				<TextButton
					href="/"
					className={styles.whatToWatch}
					icon={<CompassIcon size={16} weight="regular" aria-hidden="true" />}
					onClick={handleLinkClick}
					replace={sheetLink.replace}
				>
					What to watch?
				</TextButton>
			) : undefined}
		>
			{watchlist.length > 0 && (
				<>
					<FilterChipTabs
						className={styles.chips}
						label="Show films"
						options={[
							{ value: 'unwatched', id: tabIds.unwatched, label: VIEW_LABELS.unwatched, count: watchlist.length - watchedCount },
							{ value: 'watched', id: tabIds.watched, label: VIEW_LABELS.watched, count: watchedCount },
						]}
						value={view}
						onChange={setView}
						panelId={resultsId}
					/>
					<div className={styles.toolbarWrapper}>
						<WatchlistSearchSortBar
							searchQuery={searchQuery}
							onSearchChange={setSearchQuery}
							queueBeforeSearchCount={viewCount}
							matchCount={queue.length}
							totalCount={viewCount}
							sortMode={sortMode}
							onSortChange={setSortMode}
							sortOptions={sortOptions}
						/>
					</div>
				</>
			)}
			<div
				className={styles.results}
				id={resultsId}
				{...resultsTabpanelProps}
				ref={resultsRef}
				data-at-start={resultsAtStart}
				data-at-end={resultsAtEnd}
				onScroll={e => {
					resultsScrollTop.current = e.currentTarget.scrollTop;
				}}
			>
				{watchlist.length === 0 ? (
					<p className={styles.empty}>Films you add to your watchlist will show up here.</p>
				) : !isOpen ? null : queue.length === 0 ? (
					debouncedSearchQuery.trim() ? (
						<p className={styles.empty}>
							No films match &ldquo;{debouncedSearchQuery}&rdquo; in {VIEW_LABELS[view]}.{' '}
							{otherViewMatchCount > 0 ? (
								<button type="button" className={styles.showAllButton} onClick={() => setView(otherView)}>
									{otherViewMatchCount} match{otherViewMatchCount === 1 ? '' : 'es'} in {VIEW_LABELS[otherView]}
								</button>
							) : (
								<button type="button" className={styles.showAllButton} onClick={() => setSearchQuery('')}>
									Clear search
								</button>
							)}
						</p>
					) : (
						<p className={styles.empty}>
							{view === 'watched'
								? 'Films you mark as watched will show up here.'
								: 'Nothing to watch yet. Films you add to your watchlist will show up here.'}
						</p>
					)
				) : (
					<div ref={queueListRef}>
						<ul className={styles.list}>{queue.map(renderQueueRow)}</ul>
					</div>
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
