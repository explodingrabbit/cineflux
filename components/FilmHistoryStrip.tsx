'use client';

import { useEffect, useRef, type Ref } from 'react';
import Link from 'next/link';
import type { FilmHistoryEntry } from '@/lib/hooks/useFilmHistory';
import { buildFilmPath } from '@/lib/film-routes';
import { useHoverPanelFilm, useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { useWatchlist, type WatchStatus } from '@/lib/watchlist';
import ScrollArrowButton from './ScrollArrowButton';
import CinefluxLogo from './CinefluxLogo';
import CompactTitle from './CompactTitle';
import FilmPoster from './FilmPoster';
import HoverPanelFrame from './HoverPanelFrame';
import styles from './FilmHistoryStrip.module.css';

type FilmHistoryStripProps = {
	history: FilmHistoryEntry[];
	currentId?: number;
};

export const FilmHistoryStrip = ({ history, currentId }: FilmHistoryStripProps) => {
	const currentItemRef = useRef<HTMLAnchorElement>(null);
	const { ref: containerRef, atStart, atEnd, scrollByPage } = useScrollEdges<HTMLElement>();
	const { watchStatus } = useWatchlist();
	const { highlighted, onHighlightChange } = useHoverPanelFilm();
	const highlightedEntry = history.find(entry => entry.id === highlighted?.filmId);

	let hoverPanelContent = null;
	if (highlightedEntry) {
		hoverPanelContent = <CompactTitle title={highlightedEntry.title} meta={highlightedEntry.release_date?.slice(0, 4)} />;
	}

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
		// .actions's real width varies by route (--actions-width, set on an
		// ancestor of this container) — read it
		// live rather than assuming a fixed width, so the current item
		// always clears the overlay instead of stopping short under it.
		const actionsWidth = parseFloat(getComputedStyle(container).getPropertyValue('--actions-width')) || 104;
		const RIGHT_MARGIN = actionsWidth + 8;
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
							<FilmHistoryItem
								key={entry.id}
								ref={isCurrent ? currentItemRef : undefined}
								entry={entry}
								isCurrent={isCurrent}
								status={watchStatus(entry.id)}
								onHighlightChange={onHighlightChange}
							/>
						);
					})}
				</div>
				<div className={styles.historySpacerRight} aria-hidden="true" />
			</nav>
			{/* Outside the scrolling row: the row's backdrop-filter would make it
			    the fixed panel's containing block, clipping the panel to the strip. */}
			<HoverPanelFrame
				anchorName={highlighted?.anchorName ?? null}
				visible={highlightedEntry !== undefined}
				placement="below"
				className={styles.hoverPanel}
			>
				{hoverPanelContent}
			</HoverPanelFrame>
			{!atEnd && (
				<div className={styles.edgeBlurRight} aria-hidden="true" />
			)}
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

type FilmHistoryItemProps = {
	ref?: Ref<HTMLAnchorElement>;
	entry: FilmHistoryEntry;
	isCurrent: boolean;
	status: WatchStatus | undefined;
	onHighlightChange: HoverPanelChangeHandler;
};

function FilmHistoryItem({ ref, entry, isCurrent, status, onHighlightChange }: FilmHistoryItemProps) {
	const hoverPanelTrigger = useHoverPanelTrigger(entry.id, undefined, onHighlightChange);

	return (
		<Link
			{...hoverPanelTrigger}
			ref={ref}
			href={buildFilmPath(entry.id, entry.title)}
			className={`${styles.historyItem} ${isCurrent ? styles.historyItemActive : ''}`}
			aria-current={isCurrent ? 'page' : undefined}
		>
			<FilmPoster
				posterPath={entry.poster_path}
				alt={entry.title}
				width={46}
				height={69}
				posterSize={154}
				status={status}
				className={styles.historyThumbWrap}
			/>
		</Link>
	);
}

export default FilmHistoryStrip;
