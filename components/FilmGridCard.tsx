'use client';

import Link from 'next/link';
import { formatRuntime } from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
import MoodTag from './MoodTag';
import Tag from './Tag';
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
export default function FilmGridCard({ href, posterPath, title, year, runtime, status, tags, onClick, priority }: FilmGridCardProps) {
	const meta = [year, typeof runtime === 'number' ? formatRuntime(runtime) : null].filter(Boolean).join(' · ');

	return (
		<Link href={href} className={styles.card} onClick={onClick}>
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
			/>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			{tags && tags.length > 0 && (
				<span className={styles.tags}>
					{tags.map(tag => (
						tag.strength === undefined
							? <Tag key={tag.label} variant={tag.variant} size="sm">{tag.label}</Tag>
							: <MoodTag key={tag.label} label={tag.label} strength={tag.strength} variant={tag.variant} />
					))}
				</span>
			)}
		</Link>
	);
}
