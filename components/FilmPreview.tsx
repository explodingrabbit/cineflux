'use client';

import type { ComponentProps } from 'react';
import { CaretRightIcon, XIcon } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { buildWatchlistEntry, releaseYear, useFilmDetails } from '@/lib/hooks/useFilmDetails';
import type { WatchlistEntry, WatchStatus } from '@/lib/watchlist';
import ButtonLink from './ButtonLink';
import FilmDetails from './FilmDetails';
import FilmPoster from './FilmPoster';
import FilmReason from './FilmReason';
import IconButton from './IconButton';
import ShareFilmButton from './ShareFilmButton';
import UpvoteButton from './UpvoteButton';
import styles from './FilmPreview.module.css';

// What the card that opened the preview already knows, shown before the
// details load.
export type PreviewFilm = {
	id: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	reason?: string;
};

export type PreviewUpvote = {
	count: number;
	mine: boolean;
	onToggle: () => void;
	error?: string;
};

type FilmPreviewProps = {
	film: PreviewFilm;
	status: WatchStatus | undefined;
	// fullEntry: the film's entry built from its loaded details, absent until
	// they load. A caller adding the film can save it in place of its own.
	onStatusChange: (next: WatchStatus | undefined, fullEntry: WatchlistEntry | undefined) => void;
	// Given, the preview offers an upvote.
	upvote?: PreviewUpvote;
	onClose: () => void;
	// For "More like this", which leaves for the film's page.
	moreLikeThis?: { replace?: boolean; onClick?: () => void };
	linksVariant?: ComponentProps<typeof FilmDetails>['linksVariant'];
};

// A quick look at a film, without its suggestions: what its page's sidebar
// shows, in the layout beside the poster, with the reason it was suggested,
// an upvote where there's a list to upvote on, and a way on to its page.
// Share and Close stay put at the top while the rest scrolls, so the
// surrounding sheet or panel limits its height and lets this scroll.
export default function FilmPreview({ film, status, onStatusChange, upvote, onClose, moreLikeThis, linksVariant }: FilmPreviewProps) {
	const { film: details, directors, error, region, watchProviders, tone } = useFilmDetails(String(film.id));
	const year = film.year ?? releaseYear(details?.release_date);

	const changeStatus = (next: WatchStatus | undefined) => {
		let fullEntry: WatchlistEntry | undefined;
		if (details) fullEntry = buildWatchlistEntry(details, tone, watchProviders, region);
		onStatusChange(next, fullEntry);
	};

	let upvoteButton = null;
	if (upvote) {
		upvoteButton = <UpvoteButton count={upvote.count} mine={upvote.mine} onToggle={upvote.onToggle} error={upvote.error} />;
	}

	return (
		<div className={styles.preview}>
			<div className={styles.scroll}>
				<FilmDetails
					title={film.title}
					year={year}
					details={details}
					detailsFailed={error !== null}
					directors={directors.map(director => director.name)}
					tone={tone}
					watchProviders={watchProviders}
					status={status}
					onStatusChange={changeStatus}
					titleAs="h2"
					linksVariant={linksVariant}
					titleAside={<span className={styles.controlsRoom} />}
					poster={
						<FilmPoster
							posterPath={film.posterPath ?? details?.poster_path}
							alt={film.title}
							width={80}
							height={120}
							posterSize={154}
							status={status}
							className={styles.poster}
						/>
					}
					beforeSynopsis={film.reason ? <FilmReason reason={film.reason} className={styles.reason} /> : undefined}
					beforeWatchActions={upvoteButton}
					end={
						<ButtonLink
							href={buildFilmPath(film.id, film.title)}
							replace={moreLikeThis?.replace}
							onClick={moreLikeThis?.onClick}
							fullWidth
							trailingIcon={<CaretRightIcon size={14} weight="bold" aria-hidden="true" />}
						>
							More like this
						</ButtonLink>
					}
				/>
			</div>
			{/* Filled, so text scrolling under them doesn't show through. */}
			<div className={styles.controls}>
				<ShareFilmButton filmId={film.id} title={film.title} variant="filled" className={styles.control} />
				<IconButton
					label="Close"
					icon={<XIcon size={18} weight="bold" aria-hidden="true" />}
					variant="filled"
					className={styles.control}
					onClick={onClose}
				/>
			</div>
		</div>
	);
}
