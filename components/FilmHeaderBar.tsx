'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import FilmHistoryStrip from './FilmHistoryStrip';
import FilmSearchPanel from './FilmSearchPanel';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { fetchFilmData, type FilmData } from '@/lib/film-detail-fetchers';
import styles from './FilmHeaderBar.module.css';

export default function FilmHeaderBar() {
	const params = useParams();
	const router = useRouter();
	const pathname = usePathname();
	const filmId = params.id as string;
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
			router.push(adjacent ? `/film/${adjacent.id}` : '/search');
		}
	};

	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [panelTop, setPanelTop] = useState(0);
	const topRowRef = useRef<HTMLDivElement>(null);
	const scrollYRef = useRef(0);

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

	useEffect(() => {
		if (!isSearchOpen) return;

		// Plain `overflow: hidden` snaps scroll position to 0 the instant it's
		// applied, discarding where the user was on the page. Pinning body to
		// `position: fixed` at its current scroll offset locks scrolling without
		// that jump, then restoring scrollTo on close puts it back exactly.
		// scrollY is captured at click time (see the button below), not here —
		// by the time this effect runs, the dialog's own child effects (showModal,
		// autofocus) have already fired and may have scrolled the page themselves.
		const scrollY = scrollYRef.current;
		document.documentElement.style.overflow = 'hidden';
		document.body.style.position = 'fixed';
		document.body.style.top = `-${scrollY}px`;
		document.body.style.left = '0';
		document.body.style.right = '0';

		return () => {
			document.documentElement.style.overflow = '';
			document.body.style.position = '';
			document.body.style.top = '';
			document.body.style.left = '';
			document.body.style.right = '';
			window.scrollTo(0, scrollY);
		};
	}, [isSearchOpen]);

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
								if (!isSearchOpen) scrollYRef.current = window.scrollY;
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
