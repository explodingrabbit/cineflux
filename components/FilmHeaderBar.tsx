'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import FilmHistoryStrip from './FilmHistoryStrip';
import FilmSearchPanel from './FilmSearchPanel';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { fetchFilmData, type FilmData } from '@/lib/film-detail-fetchers';
import { buildFilmPath, parseFilmId } from '@/lib/film-routes';
import styles from './FilmHeaderBar.module.css';

export default function FilmHeaderBar() {
	const params = useParams();
	const router = useRouter();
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

	const { history, addEntry, removeEntry } = useFilmHistory();

	useEffect(() => {
		if (!film) return;
		addEntry({ id: film.id, title: film.title, poster_path: film.poster_path, release_date: film.release_date });
	}, [film, addEntry]);

	const handleRemoveFromHistory = (id: number) => {
		const adjacent = removeEntry(id);
		if (id === film?.id) {
			router.push(adjacent ? buildFilmPath(adjacent.id, adjacent.title) : '/search');
		}
	};

	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [panelTop, setPanelTop] = useState(0);
	const topRowRef = useRef<HTMLDivElement>(null);
	const captureScrollPosition = useScrollLock(isSearchOpen);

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
				<FilmHistoryStrip history={history} currentId={film?.id} onRemove={handleRemoveFromHistory} />
				{!isSearchPage && (
					<div className={styles.search}>
						<button
							type="button"
							className={styles.searchToggle}
							aria-label={isSearchOpen ? 'Close search' : 'Search for a film'}
							aria-expanded={isSearchOpen}
							onClick={() => {
								if (!isSearchOpen) captureScrollPosition();
								setIsSearchOpen(open => !open);
							}}
						>
							{isSearchOpen
								? <X size={18} weight="bold" />
								: <MagnifyingGlass size={18} weight="bold" />}
						</button>
					</div>
				)}
			</div>
			<FilmSearchPanel
				variant="modal"
				isOpen={isSearchOpen}
				onClose={() => setIsSearchOpen(false)}
				topOffset={panelTop}
			/>
		</div>
	);
}
