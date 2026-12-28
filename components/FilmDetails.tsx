'use client';

import type { ComponentProps, ReactNode, Ref } from 'react';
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
import InlineError from './InlineError';
import JoinedButtons from './JoinedButtons';
import MoodTag from './MoodTag';
import Synopsis from './Synopsis';
import Tag from './Tag';
import styles from './FilmDetails.module.css';

type FilmDetailsProps = {
	title: string;
	year: number | null;
	// Null until they load: the title, poster, slots and watch buttons show
	// at once, and the rest holds its space.
	details: TmdbFilmDetails | null;
	// The details couldn't be loaded, so they're replaced with a message.
	detailsFailed?: boolean;
	directors: string[];
	tone: FilmTone | null;
	// Undefined while they load.
	watchProviders: WatchProviders | null | undefined;
	status: WatchStatus | undefined;
	onStatusChange: (next: WatchStatus | undefined) => void;
	poster: ReactNode;
	titleAs?: 'h1' | 'h2';
	linksVariant?: ComponentProps<typeof FilmLinks>['variant'];
	// At the title's end, e.g. a Share button. A long title wraps short of it.
	titleAside?: ReactNode;
	// Full width, between the facts and the synopsis.
	beforeSynopsis?: ReactNode;
	// One more button at the end of the watchlist and watched buttons.
	extraAction?: ReactNode;
	// After the links.
	end?: ReactNode;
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
	detailsFailed = false,
	directors,
	tone,
	watchProviders,
	status,
	onStatusChange,
	poster,
	titleAs: Title = 'h1',
	linksVariant,
	titleAside,
	beforeSynopsis,
	extraAction,
	end,
	className,
	contentClassName,
	bodyClassName,
	bodyRef,
}: FilmDetailsProps) {
	const isQueued = status === 'toWatch';
	const isWatched = isWatchedStatus(status);

	let director: ReactNode = null;
	let about: ReactNode = null;
	let meta: ReactNode = null;
	let links: ReactNode = null;
	if (details) {
		const tagline = details.tagline.trim() || null;
		const synopsis = details.overview.trim() || null;
		if (directors.length > 0) {
			director = <p className={styles.director}>Directed by {directors.join(', ')}</p>;
		}
		if (tagline || synopsis) {
			about = (
				<div className={styles.about}>
					<Synopsis key={details.id} lead={tagline} text={synopsis} />
				</div>
			);
		}
		meta = (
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
		);
		links = (
			<FilmLinks
				providers={watchProviders ?? null}
				imdbId={details.imdb_id}
				wikidataId={details.wikidata_id}
				tmdbId={details.id}
				variant={linksVariant}
			/>
		);
	} else if (detailsFailed) {
		about = (
			<div className={styles.about}>
				<InlineError>Couldn’t load the details.</InlineError>
			</div>
		);
	} else {
		// Invisible stand-ins the size of what's coming, so it doesn't push
		// the rest down when it arrives.
		director = <p className={`${styles.director} ${styles.placeholder}`} aria-hidden="true">&nbsp;</p>;
		meta = (
			<div className={`${styles.meta} ${styles.placeholder}`} aria-hidden="true">
				<div className={styles.rating}>&nbsp;</div>
				<div className={styles.tagRow}>
					<Tag compact>&nbsp;</Tag>
				</div>
			</div>
		);
		about = <div className={`${styles.about} ${styles.placeholder} ${styles.synopsisPlaceholder}`} aria-hidden="true" />;
		links = <div className={`${styles.placeholder} ${styles.linksPlaceholder}`} aria-hidden="true" />;
	}

	return (
		<div className={`${styles.details} ${className ?? ''}`}>
			<div className={`${styles.content} ${contentClassName ?? ''}`}>
				<div className={styles.poster}>{poster}</div>

				<div ref={bodyRef} className={`${styles.body} ${bodyClassName ?? ''}`}>
					<div className={styles.info}>
						<div className={styles.titleRow}>
							<Title className={styles.title}>
								{title}
								{year && <span className={styles.titleYear}>{year}</span>}
							</Title>
							{titleAside && <div className={styles.titleAside}>{titleAside}</div>}
						</div>
						{director}
						{(beforeSynopsis || about) && (
							<div className={styles.lower}>
								{beforeSynopsis && <div className={styles.beforeSynopsis}>{beforeSynopsis}</div>}
								{about}
							</div>
						)}
						{meta}
					</div>

					<div className={styles.watchActions}>
						<JoinedButtons label="Your watchlist and watched status" corners="sm" size="sm">
							<Button
								stacked
								icon={<BookmarkSimpleIcon size={24} weight={isQueued ? 'fill' : 'regular'} aria-hidden="true" />}
								isActive={isQueued}
								onClick={() => onStatusChange(statusAfterBookmark(status))}
							>
								{isQueued ? 'On watchlist' : 'Add to watchlist'}
							</Button>
							<Button
								stacked
								icon={<EyeIcon size={24} weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />}
								isActive={isWatched}
								onClick={() => onStatusChange(statusAfterEye(status))}
							>
								{isWatched ? 'Watched' : 'Mark watched'}
							</Button>
							{extraAction}
						</JoinedButtons>
					</div>

					{links}
					{end && <div className={styles.end}>{end}</div>}
				</div>
			</div>
		</div>
	);
}
