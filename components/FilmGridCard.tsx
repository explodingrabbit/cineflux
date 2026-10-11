'use client';

import type { ReactNode } from 'react';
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
	// A line under the tags — e.g. a suggestion's reason (see
	// WatchlistSuggestions).
	caption?: ReactNode;
	onClick?: () => void;
	// For a card in the grid's first visible row (see FILM_GRID_PRIORITY_COUNT).
	// Skips lazy-loading and preloads the poster instead, since it's already
	// on screen at first paint rather than scrolled to.
	priority?: boolean;
	// See PosterCard.
	status?: WatchStatus;
	statusVariant?: WatchStatusControlsVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
};

// Matches FilmGrid.module.css's own breakpoints (6/4/2 columns, with its
// 20px column gap) — every caller renders this card inside that grid.
const POSTER_SIZES = '(max-width: 640px) 45vw, (max-width: 1024px) 23vw, 180px';

// Poster-first grid card: poster, title, "year · runtime", then a row of
// mood-tag chips — the shape FilmRow (a list row) and PathFilmCard (poster +
// title/year only, no tags) don't cover between them. A PosterCard, like
// PathFilmCard, with this card's own content under the poster.
export default function FilmGridCard({
	href,
	posterPath,
	title,
	year,
	runtime,
	tags,
	caption,
	onClick,
	priority,
	status,
	statusVariant,
	onStatusChange,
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
		>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			<FilmRowTags tags={tags} className={styles.tags} />
			{caption && <span className={styles.caption}>{caption}</span>}
		</PosterCard>
	);
}
