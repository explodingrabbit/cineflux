'use client';

import type { AnchorHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { isWatchedStatus, type WatchStatus } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import WatchStatusControls, { type WatchStatusControlsVariant } from './WatchStatusControls';
import styles from './PosterCard.module.css';

type PosterCardProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'onClick'> & {
	href: string;
	// The film's title: the poster's alt text, the link's label, and the
	// WatchStatusControls' button labels.
	title: string;
	posterPath: string | null;
	// Extra styling for the poster on top of the card's own (full width, 2:3).
	posterClassName?: string;
	posterSizes?: string;
	priority?: boolean;
	// For the card's link.
	linkProps?: Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick' | 'onPointerDown'>;
	// Undefined = not on the watchlist. Shown through WatchStatusControls
	// over the poster's corner, rendered only when onStatusChange is given.
	status?: WatchStatus;
	statusVariant?: WatchStatusControlsVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
	// Laid over the poster's top-left corner, on top of the link, like the
	// WatchStatusControls on the top-right.
	topLeftControl?: ReactNode;
	// Shown as when hovered, e.g. while something opened from it is open.
	isHighlighted?: boolean;
	// Whatever goes under the poster — title, year, tags, and so on.
	children?: ReactNode;
};

// A clickable card with a poster on top and the caller's content below,
// plus optional WatchStatusControls on the poster's corner. The link is a
// sibling laid over the whole card rather than its wrapper, since a button
// nested inside an <a> is invalid HTML; the controls are painted on top of
// it in turn.
// Any other div attributes (style, hover/focus handlers…) go on the card.
export default function PosterCard({
	href,
	title,
	posterPath,
	posterClassName,
	posterSizes,
	priority,
	linkProps,
	status,
	statusVariant = 'full',
	onStatusChange,
	topLeftControl,
	isHighlighted,
	children,
	className,
	...cardProps
}: PosterCardProps) {
	return (
		<div {...cardProps} className={`${styles.card} ${isHighlighted ? styles.highlighted : ''} ${className ?? ''}`}>
			<FilmPoster
				posterPath={posterPath}
				alt={title}
				width={200}
				height={300}
				posterSize={342}
				dimmed={isWatchedStatus(status)}
				className={`${styles.poster} ${posterClassName ?? ''}`}
				sizes={posterSizes}
				priority={priority}
			/>
			{children}
			<Link {...linkProps} href={href} className={styles.link} aria-label={title} />
			{topLeftControl}
			{onStatusChange && (
				<WatchStatusControls status={status} variant={statusVariant} title={title} onChange={onStatusChange} />
			)}
		</div>
	);
}
