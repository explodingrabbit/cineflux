'use client';

import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Bookmarks, CompassIcon, MagnifyingGlass } from '@phosphor-icons/react';
import FilmHistoryStrip from './FilmHistoryStrip';
import HeaderActionButton from './HeaderActionButton';
import FilmSearchPanel from './FilmSearchPanel';
import WatchlistPanel from './WatchlistPanel';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useWatchlist } from '@/lib/watchlist';
import { countQueued } from '@/lib/watchlist/queue';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useWatchlistPanel } from '@/lib/hooks/useWatchlistPanel';
import { fetchFilmData, type FilmData } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';
import styles from './FilmHeaderBar.module.css';

// `?search=` stands for "the search panel is open with this query": a link
// with it opens the panel pre-filled, and closing the panel drops it, so
// Back, a reload or a copied link doesn't open the panel again.
function SearchQueryParam({ onSearch }: { onSearch: (query: string) => void }) {
	const query = useSearchParams().get('search');

	useEffect(() => {
		if (query !== null) onSearch(query);
	}, [query, onSearch]);

	return null;
}

const clearSearchQueryParam = () => {
	const url = new URL(window.location.href);
	if (!url.searchParams.has('search')) return;
	url.searchParams.delete('search');
	window.history.replaceState(window.history.state, '', url);
};

export default function FilmHeaderBar() {
	const params = useParams();
	const pathname = usePathname();
	const rawId = params.id as string | undefined;
	const filmId = rawId ? parseFilmId(rawId) : rawId;

	const { data: filmData } = useSWR<FilmData>(
		filmId ? ['film-details', filmId] : null,
		fetchFilmData,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);
	const film = filmData?.film ?? null;

	const { history, addEntry } = useFilmHistory();

	useEffect(() => {
		if (!film) return;
		addEntry({ id: film.id, title: film.title, poster_path: film.poster_path, release_date: film.release_date });
	}, [film, addEntry]);

	const { watchlist } = useWatchlist();
	// The queue, not the whole watchlist — watched films don't need attention.
	const unwatchedCount = countQueued(watchlist);
	// Hidden only on the new-user home — that layout already has its own
	// inline search; the returning-user home (also at '/') has no hero of
	// its own, so the header's search button needs to stay available there.
	const isNewUserHome = pathname === '/' && watchlist.length === 0;
	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const { isOpen: isWatchlistOpen, scrollY: watchlistScrollY, open: openWatchlistPanel, close: closeWatchlistPanel } = useWatchlistPanel();
	const topRowRef = useRef<HTMLDivElement>(null);
	const actionsRef = useRef<HTMLDivElement>(null);
	const captureScrollPosition = useScrollLock(isSearchOpen || isWatchlistOpen, isWatchlistOpen ? watchlistScrollY : undefined);
	const [initialSearchQuery, setInitialSearchQuery] = useState('');

	const openSearchWithQuery = useCallback((query: string) => {
		captureScrollPosition();
		closeWatchlistPanel();
		setInitialSearchQuery(query);
		setIsSearchOpen(true);
	}, [captureScrollPosition, closeWatchlistPanel]);

	useLayoutEffect(() => {
		const el = actionsRef.current;
		const topRow = topRowRef.current;
		if (!el || !topRow) return;
		// .actions is absolutely positioned so it never reserves flex space
		// of its own, and its real width varies
		// by route (the search toggle is hidden on the new-user home) —
		// measure it live so FilmHistoryStrip can keep its scroll arrow and
		// trailing spacer clear of it instead of guessing a fixed width.
		const updateActionsWidth = () => {
			topRow.style.setProperty('--actions-width', `${el.getBoundingClientRect().width}px`);
		};
		updateActionsWidth();
		const observer = new ResizeObserver(updateActionsWidth);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const el = topRowRef.current;
		if (!el) return;
		const updateTop = () => {
			const bottom = el.getBoundingClientRect().bottom;
			// Exposed so other routes (e.g. the film detail page's sticky
			// column) can dock below the header without duplicating this
			// measurement — .topRow's height varies with FilmHistoryStrip,
			// which only renders once there's 2+ films of history.
			document.documentElement.style.setProperty('--film-header-height', `${bottom}px`);
		};
		updateTop();
		const observer = new ResizeObserver(updateTop);
		observer.observe(el);
		window.addEventListener('resize', updateTop);
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', updateTop);
		};
	}, []);

	return (
		<div className={styles.headerBar}>
			<div className={styles.topRow} ref={topRowRef}>
				<FilmHistoryStrip history={history} currentId={film?.id} />
				<div className={styles.actions} ref={actionsRef}>
					{watchlist.length > 0 && (
						<HeaderActionButton
							icon={<CompassIcon size={18} weight="bold" />}
							label="What to watch?"
							ariaLabel="What to watch? See suggestions from your watchlist"
							href="/"
							isCurrent={pathname === '/'}
						/>
					)}
					<HeaderActionButton
						icon={<Bookmarks size={18} weight={unwatchedCount > 0 ? 'fill' : 'bold'} />}
						label="Watchlist"
						ariaLabel="Open watchlist"
						isActive={isWatchlistOpen}
						badgeCount={unwatchedCount}
						onClick={() => {
							setIsSearchOpen(false);
							if (isWatchlistOpen) closeWatchlistPanel();
							else openWatchlistPanel();
						}}
					/>
					{!isNewUserHome && (
						<HeaderActionButton
							icon={<MagnifyingGlass size={18} weight="bold" />}
							label="Search"
							ariaLabel="Search for a film"
							isActive={isSearchOpen}
							onClick={() => {
								if (!isSearchOpen) captureScrollPosition();
								if (isWatchlistOpen) closeWatchlistPanel();
								setIsSearchOpen(open => !open);
							}}
						/>
					)}
				</div>
			</div>
			<WatchlistPanel />
			<FilmSearchPanel
				variant="modal"
				isOpen={isSearchOpen}
				onClose={() => {
					setIsSearchOpen(false);
					setInitialSearchQuery('');
					clearSearchQueryParam();
				}}
				initialQuery={initialSearchQuery}
			/>
			<Suspense fallback={null}>
				<SearchQueryParam onSearch={openSearchWithQuery} />
			</Suspense>
		</div>
	);
}
