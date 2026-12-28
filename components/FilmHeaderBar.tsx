'use client';

import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { BookmarksIcon, CompassIcon, MagnifyingGlassIcon, type Icon } from '@phosphor-icons/react';
import AccountButton from './AccountButton';
import FilmHistoryStrip from './FilmHistoryStrip';
import HeaderActionButton from './HeaderActionButton';
import MobileActionBar, { type MobileActionBarItem } from './MobileActionBar';
import FilmSearchPanel from './FilmSearchPanel';
import type { DialogMobileChrome } from './DialogPanel';
import WatchlistPanel from './WatchlistPanel';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useWatchlist } from '@/lib/watchlist';
import { countQueued } from '@/lib/watchlist/queue';
import { useHistoryLayers } from '@/lib/hooks/useHistoryLayer';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import {
	closeHeaderSheet,
	openHeaderSheet,
	useHeaderSheet,
	useHeaderSheetHistory,
	useHeaderSheetLink,
} from '@/lib/hooks/useHeaderSheet';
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

// One list for the header's buttons on desktop and the bottom bar on a phone,
// so both show the same actions under the same conditions.
type HeaderAction = {
	key: string;
	Icon: Icon;
	filled?: boolean;
	label: string;
	ariaLabel: string;
	badgeCount?: number;
} & (
	| { onClick: () => void; isExpanded: boolean; href?: never; isCurrent?: never }
	| { href: string; isCurrent: boolean; onClick?: never; isExpanded?: never }
);

const openSearchWithQuery = (query: string) => openHeaderSheet('search', query, { fromLink: true });

const closeSearch = () => {
	closeHeaderSheet('search');
	clearSearchQueryParam();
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
	const sheet = useHeaderSheet();
	const topRowRef = useRef<HTMLDivElement>(null);
	const actionsRef = useRef<HTMLDivElement>(null);
	useScrollLock(sheet.open !== null, sheet.scrollY);
	useHeaderSheetHistory();
	useHistoryLayers();
	const sheetLink = useHeaderSheetLink();

	const actions: HeaderAction[] = [];
	if (watchlist.length > 0) {
		actions.push({
			key: 'what-to-watch',
			Icon: CompassIcon,
			label: 'What to watch?',
			ariaLabel: 'What to watch? See suggestions from your watchlist',
			href: '/',
			isCurrent: pathname === '/',
		});
	}
	actions.push({
		key: 'watchlist',
		Icon: BookmarksIcon,
		filled: unwatchedCount > 0,
		label: 'Watchlist',
		ariaLabel: 'Open watchlist',
		badgeCount: unwatchedCount,
		isExpanded: sheet.open === 'watchlist',
		onClick: () => openHeaderSheet('watchlist'),
	});
	if (!isNewUserHome) {
		actions.push({
			key: 'search',
			Icon: MagnifyingGlassIcon,
			label: 'Search',
			ariaLabel: 'Search for a film',
			isExpanded: sheet.open === 'search',
			onClick: () => openHeaderSheet('search'),
		});
	}

	const actionBarItems = actions.map(({ Icon, filled, ...action }): MobileActionBarItem => {
		const item: MobileActionBarItem = {
			...action,
			icon: <Icon size={22} weight={filled ? 'fill' : 'bold'} aria-hidden="true" />,
		};
		// A link in the copy of the bar inside a sheet has to close the sheet
		// itself: following it to the page already showing leaves the sheet open.
		if (item.href !== undefined) {
			item.onClick = sheetLink.onClick;
			item.replace = sheetLink.replace;
		}
		return item;
	});

	const mobileBack: DialogMobileChrome['back'] = {};
	if (film) {
		mobileBack.label = film.title;
		mobileBack.posterPath = film.poster_path;
	} else if (pathname === '/' && watchlist.length > 0) {
		mobileBack.label = 'What to watch?';
	}
	const mobileChrome: DialogMobileChrome = {
		back: mobileBack,
		actionBar: <MobileActionBar items={actionBarItems} placement="sheet" />,
	};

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
					<div className={styles.desktopActions}>
						{actions.map(({ key, Icon, filled, label, ariaLabel, badgeCount, ...action }) => {
							const icon = <Icon size={18} weight={filled ? 'fill' : 'bold'} />;
							if (action.href !== undefined) {
								return (
									<HeaderActionButton
										key={key}
										icon={icon}
										label={label}
										ariaLabel={ariaLabel}
										href={action.href}
										isCurrent={action.isCurrent}
									/>
								);
							}
							return (
								<HeaderActionButton
									key={key}
									icon={icon}
									label={label}
									ariaLabel={ariaLabel}
									badgeCount={badgeCount}
									isActive={action.isExpanded}
									onClick={action.onClick}
								/>
							);
						})}
					</div>
					<AccountButton />
				</div>
			</div>
			<MobileActionBar items={actionBarItems} placement="viewport" />
			<WatchlistPanel mobileChrome={mobileChrome} />
			<FilmSearchPanel
				variant="modal"
				isOpen={sheet.open === 'search'}
				onClose={closeSearch}
				initialQuery={sheet.searchQuery}
				mobileChrome={mobileChrome}
				resultLink={sheetLink}
			/>
			<Suspense fallback={null}>
				<SearchQueryParam onSearch={openSearchWithQuery} />
			</Suspense>
		</div>
	);
}
