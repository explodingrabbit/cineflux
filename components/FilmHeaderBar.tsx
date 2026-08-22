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
	const scrollYRef = useRef(0);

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
				<FilmHistoryStrip history={history} currentId={currentId} />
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
