'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { Bookmarks, MagnifyingGlass, X } from '@phosphor-icons/react';
import FilmHistoryStrip from './FilmHistoryStrip';
import FilmSearchPanel from './FilmSearchPanel';
import WatchlistPanel from './WatchlistPanel';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useWatchlist } from '@/lib/watchlist';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { fetchFilmData, type FilmData } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';
import styles from './FilmHeaderBar.module.css';

export default function FilmHeaderBar() {
	const params = useParams();
	const pathname = usePathname();
	const rawId = params.id as string | undefined;
	const filmId = rawId ? parseFilmId(rawId) : rawId;
	const isSearchPage = pathname === '/search';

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
	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
	const [panelTop, setPanelTop] = useState(0);
	const topRowRef = useRef<HTMLDivElement>(null);
	const actionsRef = useRef<HTMLDivElement>(null);
	const captureScrollPosition = useScrollLock(isSearchOpen || isWatchlistOpen);

	useLayoutEffect(() => {
		const el = actionsRef.current;
		const topRow = topRowRef.current;
		if (!el || !topRow) return;
		// .actions is absolutely positioned (see FilmHeaderBar.module.css) so
		// it never reserves flex space of its own, and its real width varies
		// by route (the search toggle is hidden on /search) — measure it live
		// so FilmHistoryStrip can keep its scroll arrow and trailing spacer
		// clear of it instead of guessing a fixed width.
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
			setPanelTop(bottom);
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
					<button
						type="button"
						className={`${styles.watchlistToggle} ${watchlist.length === 0 ? styles.watchlistToggleEmpty : ''}`}
						aria-label={isWatchlistOpen ? 'Close watchlist' : 'Open watchlist'}
						aria-expanded={isWatchlistOpen}
						onClick={() => {
							if (!isWatchlistOpen) captureScrollPosition();
							setIsSearchOpen(false);
							setIsWatchlistOpen(open => !open);
						}}
					>
						<span className={styles.actionIconWrap}>
							<Bookmarks size={18} weight={watchlist.length > 0 ? 'fill' : 'bold'} />
							{watchlist.length > 0 && (
								<span className={styles.watchlistBadge}>{watchlist.length}</span>
							)}
						</span>
						<span className={styles.actionLabel}>Watchlist</span>
					</button>
					{!isSearchPage && (
						<button
							type="button"
							className={styles.searchToggle}
							aria-label={isSearchOpen ? 'Close search' : 'Search for a film'}
							aria-expanded={isSearchOpen}
							onClick={() => {
								if (!isSearchOpen) captureScrollPosition();
								setIsWatchlistOpen(false);
								setIsSearchOpen(open => !open);
							}}
						>
							{isSearchOpen
								? <X size={18} weight="bold" />
								: <MagnifyingGlass size={18} weight="bold" />}
							<span className={styles.actionLabel}>{isSearchOpen ? 'Close' : 'Search'}</span>
						</button>
					)}
				</div>
			</div>
			<WatchlistPanel
				isOpen={isWatchlistOpen}
				onClose={() => setIsWatchlistOpen(false)}
				topOffset={panelTop}
			/>
			<FilmSearchPanel
				variant="modal"
				isOpen={isSearchOpen}
				onClose={() => setIsSearchOpen(false)}
				topOffset={panelTop}
			/>
		</div>
	);
}
