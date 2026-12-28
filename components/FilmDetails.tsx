'use client';

import type { ReactNode, Ref } from 'react';
import { BookmarkSimpleIcon, EyeIcon, StarIcon } from '@phosphor-icons/react';
import type { FilmDetails as TmdbFilmDetails, WatchProviders } from '@/lib/tmdb/film';
import {
	formatRuntime,
	isWatchedStatus,
	statusAfterBookmark,
	statusAfterEye,
	type WatchStatus,
} from '@/lib/watchlist';
import { describeFilmTone, type FilmTone } from '@/lib/tone';
import { MOOD_AXIS_ICONS } from '@/lib/tone/icons';
import Button from './Button';
import FilmLinks from './FilmLinks';
import MoodTag from './MoodTag';
import Synopsis from './Synopsis';
import Tag from './Tag';
import styles from './FilmDetails.module.css';

type FilmDetailsProps = {
	title: string;
	year: number | null;
	details: TmdbFilmDetails;
	directors: string[];
	tone: FilmTone | null;
	// Undefined while they load.
	watchProviders: WatchProviders | null | undefined;
	status: WatchStatus | undefined;
	onStatusChange: (next: WatchStatus | undefined) => void;
	poster: ReactNode;
	// At the title's end, e.g. a Share button. A long title wraps short of it.
	titleAside?: ReactNode;
	className?: string;
	// The poster and everything beside and under it.
	contentClassName?: string;
	// Everything but the poster.
	bodyClassName?: string;
	bodyRef?: Ref<HTMLDivElement>;
};

// A film's poster, title, facts, synopsis, watch buttons and links. Stacked
// in a narrow column, and beside the poster where there's room.
export default function FilmDetails({
	title,
	year,
	details,
	directors,
	tone,
	watchProviders,
	status,
	onStatusChange,
	poster,
	titleAside,
	className,
	contentClassName,
	bodyClassName,
	bodyRef,
}: FilmDetailsProps) {
	const tagline = details.tagline.trim() || null;
	const synopsis = details.overview.trim() || null;
	const isQueued = status === 'toWatch';
	const isWatched = isWatchedStatus(status);

	return (
		<div className={`${styles.details} ${className ?? ''}`}>
			<div className={`${styles.content} ${contentClassName ?? ''}`}>
				<div className={styles.poster}>{poster}</div>

				<div ref={bodyRef} className={`${styles.body} ${bodyClassName ?? ''}`}>
					<div className={styles.info}>
						<div className={styles.titleRow}>
							<h1 className={styles.title}>
								{title}
								{year && <span className={styles.titleYear}>{year}</span>}
							</h1>
							{titleAside && <div className={styles.titleAside}>{titleAside}</div>}
						</div>

						{directors.length > 0 && (
							<p className={styles.director}>Directed by {directors.join(', ')}</p>
						)}

						{(tagline || synopsis) && (
							<div className={styles.about}>
								<Synopsis key={details.id} lead={tagline} text={synopsis} />
							</div>
						)}

						<div className={styles.meta}>
							<div className={styles.rating}>
								{details.runtime > 0 && (
									<span className={styles.runtime}>{formatRuntime(details.runtime)}</span>
								)}
								<span className={styles.ratingValue}>
									<StarIcon weight="fill" aria-hidden="true" />
									{details.vote_average.toFixed(1)}
								</span>
								<span className={styles.ratingCount}>({details.vote_count.toLocaleString()})</span>
							</div>

							{(details.genres.length > 0 || tone) && (
								<div className={styles.tags}>
									{details.genres.length > 0 && (
										<div className={styles.tagRow}>
											{details.genres.map(genre => (
												<Tag key={genre.id} compact>{genre.name}</Tag>
											))}
										</div>
									)}

									{tone && (
										<div className={styles.tagRow}>
											{describeFilmTone(tone).map(tag => (
												<MoodTag key={tag.label} label={tag.label} icon={MOOD_AXIS_ICONS[tag.axis][tag.pole]} strength={tag.strength} variant="muted" size="md" compact />
											))}
										</div>
									)}
								</div>
							)}
						</div>
					</div>

					<div className={styles.watchActions}>
						<Button
							icon={<BookmarkSimpleIcon size={16} weight={isQueued ? 'fill' : 'regular'} aria-hidden="true" />}
							isActive={isQueued}
							fullWidth
							compact
							onClick={() => onStatusChange(statusAfterBookmark(status))}
						>
							{isQueued ? 'On your watchlist' : 'Add to watchlist'}
						</Button>

						<Button
							icon={<EyeIcon size={16} weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />}
							isActive={isWatched}
							fullWidth
							compact
							onClick={() => onStatusChange(statusAfterEye(status))}
						>
							{isWatched ? 'Watched' : 'Mark as watched'}
						</Button>
					</div>

					<FilmLinks
						providers={watchProviders ?? null}
						imdbId={details.imdb_id}
						wikidataId={details.wikidata_id}
						tmdbId={details.id}
					/>
				</div>
			</div>
		</div>
	);
}
