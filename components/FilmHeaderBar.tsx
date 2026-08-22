'use client';

import { useEffect, useRef, useState } from 'react';
import FilmHistoryStrip from './FilmHistoryStrip';
import FilmSearchPanel from './FilmSearchPanel';
import type { FilmHistoryEntry } from '@/lib/hooks/useFilmHistory';
import styles from './FilmHeaderBar.module.css';

type FilmHeaderBarProps = {
	history: FilmHistoryEntry[];
	currentId?: number;
};

export default function FilmHeaderBar({ history, currentId }: FilmHeaderBarProps) {
	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [panelTop, setPanelTop] = useState(0);
	const topRowRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const el = topRowRef.current;
		if (!el) return;
		const updateTop = () => setPanelTop(el.getBoundingClientRect().bottom);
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
		document.body.style.overflow = isSearchOpen ? 'hidden' : '';
		return () => {
			document.body.style.overflow = '';
		};
	}, [isSearchOpen]);

	return (
		<div className={styles.headerBar}>
			<div className={styles.topRow} ref={topRowRef}>
				<FilmHistoryStrip history={history} currentId={currentId} />
				<button
					type="button"
					className={styles.searchToggle}
					aria-label={isSearchOpen ? 'Close search' : 'Search for a film'}
					aria-expanded={isSearchOpen}
					onClick={() => setIsSearchOpen(open => !open)}
				>
					{isSearchOpen ? '✕' : '🔍'}
				</button>
			</div>
			<FilmSearchPanel
				isOpen={isSearchOpen}
				onClose={() => setIsSearchOpen(false)}
				topOffset={panelTop}
			/>
		</div>
	);
}
