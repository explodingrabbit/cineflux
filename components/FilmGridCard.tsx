'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { formatRuntime, type WatchStatus } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import FilmRowTags from './FilmRowTags';
import type { FilmRowTag } from './FilmRow';
import WatchStatusToggle, { type WatchStatusToggleVariant } from './WatchStatusToggle';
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
	// Undefined = not on the watchlist. Shown through a WatchStatusToggle
	// over the poster's corner, rendered only when onStatusChange is given.
	status?: WatchStatus;
	statusVariant?: WatchStatusToggleVariant;
	onStatusChange?: (next: WatchStatus | undefined) => void;
};

// Matches FilmGrid.module.css's own breakpoints (6/4/2 columns, with its
// 20px column gap) — every caller renders this card inside that grid.
const POSTER_SIZES = '(max-width: 640px) 45vw, (max-width: 1024px) 23vw, 180px';

// Poster-first grid card: poster, title, "year · runtime", then a row of
// mood-tag chips — the shape FilmRow (a list row) and PathFilmCard (poster +
// title/year only, no tags) don't cover between them. Reuses the same
// pieces both of those already reuse (FilmPoster, Tag/MoodTag) rather than
// duplicating their markup.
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
	statusVariant = 'full',
	onStatusChange,
}: FilmGridCardProps) {
	const meta = [year, typeof runtime === 'number' ? formatRuntime(runtime) : null].filter(Boolean).join(' · ');

	return (
		<div className={styles.card}>
			<FilmPoster
				posterPath={posterPath}
				alt={title}
				width={200}
				height={300}
				posterSize={342}
				dimmed={status === 'watched'}
				className={styles.poster}
				sizes={POSTER_SIZES}
				priority={priority}
			/>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			<FilmRowTags tags={tags} className={styles.tags} />
			{caption && <span className={styles.caption}>{caption}</span>}
			{/* Covers the whole card (painted on top of the content above, since
			    it comes later in the DOM) so the card stays clickable everywhere
			    except .statusToggle below, which is painted on top of THIS in
			    turn. A sibling, not an ancestor, of that button: a button nested
			    inside an <a> is invalid HTML. */}
			<Link href={href} className={styles.cardLink} aria-label={title} onClick={onClick} />
			{onStatusChange && (
				<WatchStatusToggle
					status={status}
					variant={statusVariant}
					title={title}
					onChange={onStatusChange}
					className={styles.statusToggle}
				/>
			)}
		</div>
	);
}
