'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { X } from '@phosphor-icons/react';
import type { FilmHistoryEntry } from '@/lib/hooks/useFilmHistory';
import { buildFilmPath } from '@/lib/film-routes';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import ScrollArrowButton from './ScrollArrowButton';
import CinefluxLogo from './CinefluxLogo';
import styles from './FilmHistoryStrip.module.css';

type FilmHistoryStripProps = {
	history: FilmHistoryEntry[];
	currentId?: number;
	onRemove: (id: number) => void;
};

const getThumbUrl = (posterPath: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w154${posterPath}`;
};

export const FilmHistoryStrip = ({ history, currentId, onRemove }: FilmHistoryStripProps) => {
	const currentItemRef = useRef<HTMLAnchorElement>(null);
	const { ref: containerRef, atStart, atEnd, scrollByPage } = useScrollEdges<HTMLElement>([history.length]);

	useEffect(() => {
		// `history` gets the new film appended one render after `currentId`
		// itself updates (a separate effect upstream does the appending), so
		// depend on both — otherwise this can fire while the matching entry
		// (and thus the ref) doesn't exist yet, then never fire again once it does.
		const item = currentItemRef.current;
		const container = containerRef.current;
		if (!item || !container) return;

		// Scroll the strip's own scrollLeft directly instead of
		// item.scrollIntoView(): scrollIntoView walks up every scrollable
		// ancestor (including the window), and combined with this strip
		// living in a `position: sticky` header that can nudge the whole
		// page's vertical scroll by a few pixels. This strip only ever
		// needs to scroll horizontally.
		// Measured via getBoundingClientRect rather than offsetLeft/offsetWidth:
		// offsetLeft is relative to offsetParent, and .historyItemsRow (which sits
		// between this item and .historyStrip) has a backdrop-filter, which modern
		// browsers treat as a containing block — making IT the offsetParent instead
		// of .historyStrip, and silently breaking offsetLeft-based math. Rect diffs
		// against the container are immune to that.
		// Matches .historyItem's scroll-margin-left/right, keeping items
		// clear of the logo zone and the search button overlay.
		const LEFT_MARGIN = 64;
		const RIGHT_MARGIN = 64;
		const itemRect = item.getBoundingClientRect();
		const containerRect = container.getBoundingClientRect();
		const itemLeft = container.scrollLeft + (itemRect.left - containerRect.left) - LEFT_MARGIN;
		const itemRight = container.scrollLeft + (itemRect.right - containerRect.left) + RIGHT_MARGIN;
		const viewLeft = container.scrollLeft;
		const viewRight = viewLeft + container.clientWidth;

		if (itemLeft < viewLeft) {
			container.scrollTo({ left: itemLeft, behavior: 'smooth' });
		} else if (itemRight > viewRight) {
			container.scrollTo({ left: itemRight - container.clientWidth, behavior: 'smooth' });
		}
	}, [currentId, history, containerRef]);

	return (
		<div className={styles.historyStripWrapper}>
			<div className={styles.logoZone} aria-hidden="true">
				<CinefluxLogo className={styles.logo} />
			</div>
			<ScrollArrowButton
				direction="left"
				visible={!atStart}
				onClick={() => scrollByPage('left')}
				label="Scroll history left"
				small
			/>
			<nav ref={containerRef} className={styles.historyStrip} aria-label="Recently viewed films">
				<div className={styles.historySpacerLeft} aria-hidden="true" />
				<div className={styles.historyItemsRow}>
					{history.map(entry => {
						const isCurrent = entry.id === currentId;
						return (
							<Link
								key={entry.id}
								ref={isCurrent ? currentItemRef : undefined}
								href={buildFilmPath(entry.id, entry.title)}
								className={`${styles.historyItem} ${isCurrent ? styles.historyItemActive : ''}`}
								aria-current={isCurrent ? 'page' : undefined}
							>
								<button
									type="button"
									className={styles.historyItemRemove}
									aria-label={`Remove ${entry.title} from history`}
									onClick={e => {
										e.preventDefault();
										e.stopPropagation();
										onRemove(entry.id);
									}}
								>
									<X size={12} weight="bold" aria-hidden="true" />
								</button>
								<Image
									src={getThumbUrl(entry.poster_path)}
									alt={entry.title}
									width={46}
									height={69}
									className={styles.historyThumb}
								/>
								<span className={styles.historyTitle}>
									<span className={styles.historyTitleText}>{entry.title}</span>
									{entry.release_date && (
										<span className={styles.historyYear}>
											{new Date(entry.release_date).getFullYear()}
										</span>
									)}
								</span>
							</Link>
						);
					})}
				</div>
				<div className={styles.historySpacerRight} aria-hidden="true" />
			</nav>
			<ScrollArrowButton
				direction="right"
				visible={!atEnd}
				onClick={() => scrollByPage('right')}
				label="Scroll history right"
				small
			/>
		</div>
	);
};

export default FilmHistoryStrip;
