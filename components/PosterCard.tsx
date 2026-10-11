'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import type { WatchStatus } from '@/lib/watchlist';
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
	// Passed straight through to FilmPoster — see its own props.
	posterSizes?: string;
	priority?: boolean;
	onClick?: () => void;
	// Undefined = not on the watchlist. Shown through WatchStatusControls
	// over the poster's corner, rendered only when onStatusChange is given.
	status?: WatchStatus;
	statusVariant?: WatchStatusControlsVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
	// Whatever goes under the poster — title, year, tags, and so on.
	children?: ReactNode;
};

// A clickable card with a poster on top and the caller's content below,
// plus optional WatchStatusControls on the poster's corner — the shell both
// FilmGridCard and PathFilmCard are built on. The link is a sibling laid
// over the whole card rather than its wrapper, since a button nested inside
// an <a> is invalid HTML; the controls are painted on top of it in turn.
// Any other div attributes (style, hover/focus handlers…) go on the card.
export default function PosterCard({
	href,
	title,
	posterPath,
	posterClassName,
	posterSizes,
	priority,
	onClick,
	status,
	statusVariant = 'full',
	onStatusChange,
	children,
	className,
	...cardProps
}: PosterCardProps) {
	return (
		<div {...cardProps} className={`${styles.card} ${className ?? ''}`}>
			<FilmPoster
				posterPath={posterPath}
				alt={title}
				width={200}
				height={300}
				posterSize={342}
				dimmed={status === 'watched'}
				className={`${styles.poster} ${posterClassName ?? ''}`}
				sizes={posterSizes}
				priority={priority}
			/>
			{children}
			<Link href={href} className={styles.link} aria-label={title} onClick={onClick} />
			{onStatusChange && (
				<WatchStatusControls status={status} variant={statusVariant} title={title} onChange={onStatusChange} />
			)}
		</div>
	);
}
