import type { ReactNode } from 'react';
import Image from 'next/image';
import type { WatchStatus } from '@/lib/watchlist';
import WatchStatusBadge from './WatchStatusBadge';
import styles from './FilmPoster.module.css';

type FilmPosterProps = {
	posterPath: string | null | undefined;
	alt: string;
	width: number;
	height: number;
	posterSize: 92 | 154 | 342 | 500;
	status?: WatchStatus;
	// Darkens the poster the way a watched film reads everywhere — implied by
	// status 'watched', so only needed by a caller showing watched state some
	// other way (e.g. WatchStatusControls instead of the status badge).
	dimmed?: boolean;
	className?: string;
	// Layered over the poster after the scrim and status badge, inside the same
	// relative-positioned, container-queried wrapper — e.g. a hover-reveal
	// control a caller wants anchored to the poster itself rather than its
	// own, larger layout (see the film page's WatchStatusControls). This
	// component stays agnostic to what that overlay actually is.
	overlay?: ReactNode;
	// Passed straight through to next/image — a caller rendering many
	// posters in a responsive grid supplies this so the browser requests an
	// appropriately-sized source per breakpoint instead of guessing from the
	// intrinsic width/height alone.
	sizes?: string;
	// 'lazy' (the default) defers loading until the poster nears the
	// viewport; 'eager' loads it immediately. Ignored when priority is set,
	// since Next forces eager loading for a priority image regardless.
	loading?: 'lazy' | 'eager';
	// For a poster that's almost certainly above the fold (e.g. a long,
	// non-paginated grid's first row) — disables lazy loading and preloads
	// it, same as Next's own guidance for a page's LCP image. Also sets
	// fetchPriority to 'high' automatically unless overridden below.
	priority?: boolean;
	// Hints the browser's own fetch scheduling independently of priority —
	// for a poster that's visible but not the page's LCP image, so it still
	// isn't starved behind lazier ones without opting into full preload.
	fetchPriority?: 'high' | 'low' | 'auto';
};

const getPosterUrl = (posterPath: string | null | undefined, posterSize: number) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w${posterSize}${posterPath}`;
};

export default function FilmPoster({
	posterPath,
	alt,
	width,
	height,
	posterSize,
	status,
	dimmed,
	className,
	overlay,
	sizes,
	loading = 'lazy',
	priority,
	fetchPriority,
}: FilmPosterProps) {
	return (
		<span className={`${styles.wrapper} ${className ?? ''}`}>
			<Image
				src={getPosterUrl(posterPath, posterSize)}
				alt={alt}
				width={width}
				height={height}
				sizes={sizes}
				loading={priority ? undefined : loading}
				priority={priority}
				fetchPriority={fetchPriority}
				className={styles.image}
			/>
			{(dimmed || status === 'watched') && <span className={styles.scrim} aria-hidden="true" />}
			{status && <WatchStatusBadge status={status} />}
			{overlay}
		</span>
	);
}
