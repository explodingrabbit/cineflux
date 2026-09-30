'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCircle, GoogleLogo, X } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import Button from './Button';
import CollapsibleSection from './CollapsibleSection';
import DialogPanel from './DialogPanel';
import FilmRow, { type FilmRowTag } from './FilmRow';
import FilterControls from './FilterControls';
import GenreFilterPanel from './GenreFilterPanel';
import MoodFilterPanel from './MoodFilterPanel';
import SearchField from './SearchField';
import SortMenu from './SortMenu';
import Spinner from './Spinner';
import styles from './WatchlistPanel.module.css';
import { useAuth } from '@/lib/cognito/client';
import {
	EMPTY_MOOD_FILTER,
	QUEUE_SORT_OPTIONS,
	compareByQueueSort,
	formatRelativeAddedAt,
	genreCountsForWatchlist,
	genreMatchCount,
	isFullMoodMatch,
	isGenreFilterActive,
	isMoodFilterActive,
	joinWithOr,
	matchedGenreLabels,
	matchedMoodLabels,
	matchesGenreFilter,
	matchesMoodFilter,
	matchesSearchQuery,
	moodMatchStrength,
	pickedMoodAxisCount,
	pickedMoodLabels,
	type GenreFilter,
	type MoodFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';

type WatchlistPanelProps = {
	isOpen: boolean;
	onClose: () => void;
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

	const [viewMode, setViewMode] = useState<'list' | 'filters'>('list');
	const [moodFilter, setMoodFilter] = useState<MoodFilter>(EMPTY_MOOD_FILTER);
	const [genreFilter, setGenreFilter] = useState<GenreFilter>([]);
	const [searchQuery, setSearchQuery] = useState('');
	// The input itself stays bound to the raw, instant value above so typing
	// never feels laggy — only the actual filtering/highlighting/scroll-reset
	// below reacts to the debounced value, so a fast typist doesn't re-filter
	// (and jump the scroll position) on every keystroke.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
	const [sortMode, setSortMode] = useState<QueueSortMode>('best');
	// Below this width the toolbar has no room for both the search box and a
	// separate "X of Y films" count — the count folds into the search
	// placeholder instead (see the toolbar JSX below).
	const isMobile = useMediaQuery('(max-width: 768px)');
	const [pendingWatchedIds, setPendingWatchedIds] = useState<Set<number>>(new Set());
	const pendingTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
	// Set right before an interaction that removes a row a screen reader/
	// keyboard user might have had focus inside — checked on the next render
	// so focus that would otherwise fall back to <body> lands somewhere
	// sensible instead. Harmless (a no-op) when focus wasn't actually there.
	const pendingFocusRestore = useRef(false);
	const justMarkedFilmId = useRef<number | null>(null);
	const justUndoneFilmId = useRef<number | null>(null);
	const queueListRef = useRef<HTMLDivElement>(null);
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

	const genreCounts = useMemo(() => genreCountsForWatchlist(watchlist), [watchlist]);

	const filtered = watchlist.filter(
		entry => matchesMoodFilter(entry, moodFilter) && matchesGenreFilter(entry, genreFilter)
	);
	const matchCount = filtered.length;
	const hiddenCount = watchlist.length - matchCount;

	// While filtering, the strongest matches lead — everything already passes
	// the filter, so ranking by how strongly it leans toward the picked poles
	// is more useful here than the usual watched-recency order. Mood is the
	// primary key and genre-match-count a secondary tie-break within it; when
	// no mood axis is picked, moodMatchStrength is uniformly 0 for every
	// entry, so this collapses to ranking by genre-match-count alone.
	const isAnyFilterActive = isMoodFilterActive(moodFilter) || isGenreFilterActive(genreFilter);
	const orderedFiltered = isAnyFilterActive
		? [...filtered].sort((a, b) => {
				const moodDiff = moodMatchStrength(b, moodFilter) - moodMatchStrength(a, moodFilter);
				return moodDiff !== 0 ? moodDiff : genreMatchCount(b, genreFilter) - genreMatchCount(a, genreFilter);
			})
		: filtered;

	const queueBeforeSearch = orderedFiltered.filter(entry => !entry.watchedAt || pendingWatchedIds.has(entry.filmId));
	const watched = isAnyFilterActive
		? orderedFiltered.filter(entry => entry.watchedAt && !pendingWatchedIds.has(entry.filmId))
		: orderedFiltered
			.filter(entry => entry.watchedAt && !pendingWatchedIds.has(entry.filmId))
			.sort((a, b) => b.watchedAt!.localeCompare(a.watchedAt!));

	// Edge fades on .results/.filtersBody hint that there's more to scroll to
	// (see WatchlistPanel.module.css) — same mask-image pattern as
	// PathSection's horizontal strip, just toggled on scrollTop/scrollHeight
	// instead of scrollLeft/scrollWidth.
	const { ref: resultsRef, atStart: resultsAtStart, atEnd: resultsAtEnd } = useScrollEdges<HTMLDivElement>(
		[queueBeforeSearch.length, watched.length],
		'y'
	);
	const { ref: filtersBodyRef, atStart: filtersBodyAtStart, atEnd: filtersBodyAtEnd } = useScrollEdges<HTMLDivElement>(
		[],
		'y'
	);

	useEffect(() => {
		resultsRef.current?.scrollTo(0, 0);
	}, [moodFilter, genreFilter, debouncedSearchQuery, sortMode, viewMode, resultsRef]);

	// Search and sort apply only to the queue — the Watched section above is
	// untouched by either, on purpose.
	const searchedQueue = queueBeforeSearch.filter(entry => matchesSearchQuery(entry, debouncedSearchQuery));

	// Below 2 picks, "matches everything picked" and "matches something picked"
	// are the same concept, so grouping only kicks in once that distinction is
	// meaningful — and only under the default "Best match" sort: picking any
	// other sort abandons the mood grouping entirely for one flat list,
	// regardless of how many mood axes are picked. searchedQueue is already
	// sorted by moodMatchStrength when sortMode is 'best', so filtering it
	// twice keeps each group's internal order without a re-sort.
	const hasGroupedMoodMatches = sortMode === 'best' && pickedMoodAxisCount(moodFilter) >= 2;
	const queue = sortMode === 'best' ? searchedQueue : [...searchedQueue].sort(compareByQueueSort(sortMode));
	const queueFull = hasGroupedMoodMatches ? queue.filter(entry => isFullMoodMatch(entry, moodFilter)) : [];
	const queuePartial = hasGroupedMoodMatches ? queue.filter(entry => !isFullMoodMatch(entry, moodFilter)) : [];

	const handleShowAll = () => {
		setMoodFilter(EMPTY_MOOD_FILTER);
		setGenreFilter([]);
	};

	const rowTags = (entry: WatchlistEntry): FilmRowTag[] => [
		...(isMoodFilterActive(moodFilter) ? matchedMoodLabels(entry, moodFilter).map(label => ({ label })) : []),
		...(isGenreFilterActive(genreFilter)
			? matchedGenreLabels(entry, genreFilter).map(label => ({ label, variant: 'muted' as const }))
			: []),
	];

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
						tags={rowTags(entry)}
						highlightQuery={debouncedSearchQuery}
						meta={sortMode === 'added' ? formatRelativeAddedAt(entry.addedAt) : undefined}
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

	if (viewMode === 'filters') {
		return (
			<DialogPanel
				dialogRef={dialogRef}
				onBackdropClick={handleBackdropClick}
				title="What to watch"
				titleRef={titleRef}
				leading={
					<button
						type="button"
						className={styles.backButton}
						aria-label="Back to watchlist"
						onClick={() => setViewMode('list')}
					>
						<ArrowLeft size={18} weight="bold" aria-hidden="true" />
					</button>
				}
				trailing={
					<button
						type="button"
						className={styles.resetButton}
						onClick={() => {
							handleShowAll();
							setViewMode('list');
						}}
					>
						Reset all
					</button>
				}
			>
				<div className={styles.filtersBody} ref={filtersBodyRef} data-at-start={filtersBodyAtStart} data-at-end={filtersBodyAtEnd}>
					<MoodFilterPanel filter={moodFilter} onChange={setMoodFilter} />
					<GenreFilterPanel genreCounts={genreCounts} selected={genreFilter} onChange={setGenreFilter} />
				</div>
				<div className={styles.filtersFooter}>
					<span className={styles.filtersFooterCount}>
						{matchCount} of {watchlist.length} films match
					</span>
					<Button commit onClick={() => setViewMode('list')}>
						Show {matchCount} films
					</Button>
				</div>
			</DialogPanel>
		);
	}

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title="Watchlist"
			titleRef={titleRef}
		>
			<div className={styles.controls}>
				<FilterControls
					onEditAny={() => setViewMode('filters')}
					facets={[
						{
							key: 'mood',
							label: 'Mood',
							picks: pickedMoodLabels(moodFilter),
							join: labels => labels.join(' · '),
							onEdit: () => setViewMode('filters'),
							onClear: () => setMoodFilter(EMPTY_MOOD_FILTER),
						},
						{
							key: 'genre',
							label: 'Genre',
							picks: genreFilter,
							join: joinWithOr,
							onEdit: () => setViewMode('filters'),
							onClear: () => setGenreFilter([]),
						},
					]}
				/>
			</div>
			{watchlist.length > 0 && (
				<div className={styles.toolbar}>
					<SearchField
						id="watchlist-search"
						label="Search watchlist"
						value={searchQuery}
						onChange={setSearchQuery}
						placeholder={isMobile ? `Search ${queueBeforeSearch.length} films` : 'Search by title or year'}
					/>
					<span className={styles.toolbarCount}>
						{queue.length} of {watchlist.length} films
					</span>
					<SortMenu label="Sort watchlist" options={QUEUE_SORT_OPTIONS} selected={sortMode} onChange={setSortMode} />
				</div>
			)}
			<div className={styles.results} ref={resultsRef} data-at-start={resultsAtStart} data-at-end={resultsAtEnd}>
				{watchlist.length === 0 ? (
					<p className={styles.empty}>Films you add to your watchlist will show up here.</p>
				) : queueBeforeSearch.length === 0 && watched.length === 0 ? (
					<p className={styles.empty}>
						No films on your watchlist match these filters.{' '}
						<button type="button" className={styles.showAllButton} onClick={handleShowAll}>
							Show all
						</button>
					</p>
				) : (
					<>
						{queueBeforeSearch.length === 0 ? (
							<p className={styles.empty}>Everything on your watchlist is marked watched.</p>
						) : queue.length === 0 ? (
							<p className={styles.empty}>
								No films match &ldquo;{debouncedSearchQuery}&rdquo; with these filters.
								<br />
								<span className={styles.emptyHint}>Search only looks inside the current filters.</span>{' '}
								<button type="button" className={styles.showAllButton} onClick={() => setSearchQuery('')}>
									Clear search
								</button>
							</p>
						) : (
							<div ref={queueListRef}>
								{hasGroupedMoodMatches ? (
									<>
										{queueFull.length > 0 && (
											<CollapsibleSection key="full" label="Best matches" count={queueFull.length} defaultOpen>
												{queueFull.map(renderQueueRow)}
											</CollapsibleSection>
										)}
										{queuePartial.length > 0 && (
											<CollapsibleSection key="partial" label="Partial matches" count={queuePartial.length} defaultOpen={queueFull.length === 0}>
												{queuePartial.map(renderQueueRow)}
											</CollapsibleSection>
										)}
									</>
								) : (
									<ul className={styles.list}>{queue.map(renderQueueRow)}</ul>
								)}
							</div>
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
												tags={rowTags(entry)}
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
						{hiddenCount > 0 && (
							<p className={styles.hiddenNote}>
								{hiddenCount} more film{hiddenCount === 1 ? '' : 's'} hidden by filters ·{' '}
								<button type="button" className={styles.showAllButton} onClick={handleShowAll}>
									Show all
								</button>
							</p>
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
