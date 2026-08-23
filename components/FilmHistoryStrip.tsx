'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { FilmHistoryEntry } from '@/lib/hooks/useFilmHistory';
import styles from './FilmHistoryStrip.module.css';

type FilmHistoryStripProps = {
	history: FilmHistoryEntry[];
	currentId?: number;
};

const getThumbUrl = (posterPath: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w154${posterPath}`;
};

export const FilmHistoryStrip = ({ history, currentId }: FilmHistoryStripProps) => {
	const currentItemRef = useRef<HTMLAnchorElement>(null);

	useEffect(() => {
		// `history` gets the new film appended one render after `currentId`
		// itself updates (a separate effect upstream does the appending), so
		// depend on both — otherwise this can fire while the matching entry
		// (and thus the ref) doesn't exist yet, then never fire again once it does.
		currentItemRef.current?.scrollIntoView({
			behavior: 'smooth',
			inline: 'nearest',
			block: 'nearest',
		});
	}, [currentId, history]);

	if (history.length < 2) return null;

	return (
		<nav className={styles.historyStrip} aria-label="Recently viewed films">
			{history.map(entry => {
				const isCurrent = entry.id === currentId;
				return (
					<Link
						key={entry.id}
						ref={isCurrent ? currentItemRef : undefined}
						href={`/film/${entry.id}`}
						className={`${styles.historyItem} ${isCurrent ? styles.historyItemActive : ''}`}
						aria-current={isCurrent ? 'page' : undefined}
					>
						<Image
							src={getThumbUrl(entry.poster_path)}
							alt={entry.title}
							width={46}
							height={69}
							className={styles.historyThumb}
						/>
						<span className={styles.historyTitle}>{entry.title}</span>
					</Link>
				);
			})}
		</nav>
	);
};

export default FilmHistoryStrip;
