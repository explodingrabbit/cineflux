'use client';

import type { ComponentProps, HTMLAttributes, ReactNode } from 'react';
import { formatRuntime, type WatchStatus } from '@/lib/watchlist';
import FilmRowTags from './FilmRowTags';
import type { FilmRowTag } from './FilmRow';
import PosterCard from './PosterCard';
import type { WatchStatusControlsVariant } from './WatchStatusControls';
import styles from './FilmGridCard.module.css';

type FilmGridCardProps = Pick<HTMLAttributes<HTMLDivElement>, 'style' | 'onMouseEnter' | 'onMouseLeave' | 'onFocus' | 'onBlur'> & {
	href: string;
	posterPath: string | null;
	title: string;
	year?: number | null;
	runtime?: number;
	tags?: FilmRowTag[];
	linkProps?: ComponentProps<typeof PosterCard>['linkProps'];
	// For a card in the grid's first visible row. Skips lazy-loading and
	// preloads the poster instead, since it's already
	// on screen at first paint rather than scrolled to.
	priority?: boolean;
	status?: WatchStatus;
	statusVariant?: WatchStatusControlsVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
	topLeftControl?: ReactNode;
	isHighlighted?: boolean;
};

// Matches the film grid's breakpoints (6/4/2 columns, with its 20px column
// gap) — every caller renders this card inside that grid.
const POSTER_SIZES = '(max-width: 640px) 45vw, (max-width: 1024px) 23vw, 180px';

// Poster-first grid card: poster, title, "year · runtime", then a row of
// mood-tag chips.
export default function FilmGridCard({
	href,
	posterPath,
	title,
	year,
	runtime,
	tags,
	linkProps,
	priority,
	status,
	statusVariant,
	onStatusChange,
	topLeftControl,
	isHighlighted,
	...cardProps
}: FilmGridCardProps) {
	const meta = [year, typeof runtime === 'number' ? formatRuntime(runtime) : null].filter(Boolean).join(' · ');

	return (
		<PosterCard
			{...cardProps}
			href={href}
			title={title}
			posterPath={posterPath}
			posterSizes={POSTER_SIZES}
			priority={priority}
			linkProps={linkProps}
			status={status}
			statusVariant={statusVariant}
			onStatusChange={onStatusChange}
			topLeftControl={topLeftControl}
			isHighlighted={isHighlighted}
			className={styles.card}
		>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			<FilmRowTags tags={tags} className={styles.tags} />
		</PosterCard>
	);
}
