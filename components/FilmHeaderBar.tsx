'use client';

import { useEffect, useState } from 'react';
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

	useEffect(() => {
		if (!isSearchOpen) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setIsSearchOpen(false);
		};
		document.body.style.overflow = 'hidden';
		window.addEventListener('keydown', onKeyDown);
		return () => {
			document.body.style.overflow = '';
			window.removeEventListener('keydown', onKeyDown);
		};
	}, [isSearchOpen]);

	return (
		<div className={styles.headerBar}>
			<div className={styles.topRow}>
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
			{isSearchOpen && (
				<>
					<div className={styles.searchBackdrop} onClick={() => setIsSearchOpen(false)} />
					<FilmSearchPanel onNavigate={() => setIsSearchOpen(false)} />
				</>
			)}
		</div>
	);
}
