'use client';

import Link from 'next/link';
import { formatRuntime } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import FilmRowTags from './FilmRowTags';
import PosterWatchedToggle from './PosterWatchedToggle';
import type { FilmRowTag } from './FilmRow';
import type { WatchStatus } from './WatchStatusBadge';
import styles from './FilmGridCard.module.css';

type FilmGridCardProps = {
	href: string;
	posterPath: string | null;
	title: string;
	year?: number | null;
	runtime?: number;
	status?: WatchStatus;
	tags?: FilmRowTag[];
	onClick?: () => void;
	// For a card in the grid's first visible row — see WatchlistResultsSection,
	// its one caller. Skips lazy-loading and preloads the poster instead,
	// since it's already on screen at first paint rather than scrolled to.
	priority?: boolean;
	watched?: boolean;
	onToggleWatched?: () => void;
};

// Matches WatchlistResultsSection.module.css's own .grid breakpoints (6/4/2
// columns, with its 20px column gap) — this card has exactly one caller, so
// it's simpler to mirror that grid's math here than to thread a `sizes`
// prop through for a single, unchanging shape.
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
	status,
	tags,
	onClick,
	priority,
	watched,
	onToggleWatched,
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
				status={status}
				className={styles.poster}
				sizes={POSTER_SIZES}
				priority={priority}
				overlay={watched && <span className={styles.scrim} aria-hidden="true" />}
			/>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			<FilmRowTags tags={tags} className={styles.tags} />
			{/* Covers the whole card (painted on top of the content above, since
			    it comes later in the DOM) so the card stays clickable everywhere
			    except .watchedToggle below, which is painted on top of THIS in
			    turn. A sibling, not an ancestor, of that button: a button nested
			    inside an <a> is invalid HTML. */}
			<Link href={href} className={styles.cardLink} aria-label={title} onClick={onClick} />
			{onToggleWatched && (
				<PosterWatchedToggle
					checked={Boolean(watched)}
					label={watched ? `Mark ${title} as unwatched` : `Mark ${title} as watched`}
					onChange={onToggleWatched}
					className={styles.watchedToggle}
				/>
			)}
		</div>
	);
}
