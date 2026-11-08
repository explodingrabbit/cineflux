'use client';

import type { CSSProperties } from 'react';
import { formatRuntime, type WatchStatus } from '@/lib/watchlist';
import FilmRowTags from './FilmRowTags';
import type { FilmRowTag } from './FilmRow';
import PosterCard from './PosterCard';
import type { WatchStatusControlsVariant } from './WatchStatusControls';
import styles from './FilmGridCard.module.css';

type FilmGridCardProps = {
	href: string;
	posterPath: string | null;
	title: string;
	year?: number | null;
	runtime?: number;
	tags?: FilmRowTag[];
	onClick?: () => void;
	// For a card in the grid's first visible row. Skips lazy-loading and
	// preloads the poster instead, since it's already
	// on screen at first paint rather than scrolled to.
	priority?: boolean;
	status?: WatchStatus;
	statusVariant?: WatchStatusControlsVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
	// A CSS anchor name (a dashed ident) a floating panel can position against.
	anchorName?: string;
	// True while the card is hovered or anything in it has focus.
	onActiveChange?: (active: boolean) => void;
};

type AnchorCardStyle = CSSProperties & { '--card-anchor'?: string };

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
	onClick,
	priority,
	status,
	statusVariant,
	onStatusChange,
	anchorName,
	onActiveChange,
}: FilmGridCardProps) {
	const meta = [year, typeof runtime === 'number' ? formatRuntime(runtime) : null].filter(Boolean).join(' · ');

	return (
		<PosterCard
			href={href}
			title={title}
			posterPath={posterPath}
			posterSizes={POSTER_SIZES}
			priority={priority}
			onClick={onClick}
			status={status}
			statusVariant={statusVariant}
			onStatusChange={onStatusChange}
			className={styles.card}
			style={anchorName ? ({ '--card-anchor': anchorName } as AnchorCardStyle) : undefined}
			onMouseEnter={onActiveChange && (() => onActiveChange(true))}
			onMouseLeave={onActiveChange && (() => onActiveChange(false))}
			onFocus={onActiveChange && (() => onActiveChange(true))}
			onBlur={onActiveChange && (() => onActiveChange(false))}
		>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			<FilmRowTags tags={tags} className={styles.tags} />
		</PosterCard>
	);
}
