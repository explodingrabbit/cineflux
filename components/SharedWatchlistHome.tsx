'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { MAX_POSTERS, recordVisit, removeEntry } from '@/lib/hooks/useSharedHistory';
import { SharedWatchlistNotFoundError, useOwnWatchlistLink, useSharedWatchlist } from '@/lib/hooks/useSharedWatchlist';
import { useUpvotesWithSignIn } from '@/lib/hooks/useUpvotesWithSignIn';
import { watchStatusOf, type WatchlistEntry, type WatchlistProvider, type WatchStatus } from '@/lib/watchlist';
import { FEW_UNWATCHED_MAX } from '@/lib/watchlist/queue';
import { useOwnShareId } from '@/lib/watchlist/shareLink';
import { ownEntryFromShared } from '@/lib/watchlist/shared';
import { useSharedEntries, useSharedFilmTones } from '@/lib/watchlist/sharedEnrichment';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import Button from './Button';
import LoadingIndicator from './LoadingIndicator';
import SharedWatchlistFiltered from './SharedWatchlistFiltered';
import SignInPromptDialog from './SignInPromptDialog';
import WatchlistGrid from './WatchlistGrid';
import WatchlistHomeHeading from './WatchlistHomeHeading';
import styles from './SharedWatchlistHome.module.css';

// 'few': too few films to be worth filtering — a plain grid instead.
type SharedMode = 'few' | 'many';

const NO_PROVIDERS: ReadonlyMap<number, WatchlistProvider[]> = new Map();

// Someone else's unwatched films, to choose from together with What to
// watch's own filters. The visitor's own watchlist is only touched when they
// add or remove a film.
export default function SharedWatchlistHome({ shareId }: { shareId: string }) {
	const { data, error, mutate } = useSharedWatchlist(shareId);
	const films = data?.films;
	const ownWatchlistLink = useOwnWatchlistLink();
	const { watchlist, setWatchStatus } = useSyncedWatchlist();
	const tones = useSharedFilmTones(films);
	const fewEntries = useSharedEntries(films, tones, NO_PROVIDERS);
	const ownShareId = useOwnShareId();
	// Counted on the sharer's list only, never the visitor's own.
	const { upvotes, prompt: upvotePrompt } = useUpvotesWithSignIn(shareId, {
		message: `Your upvote will count on ${data?.name || 'this watchlist'}.`,
	});
	const isNotFound = error instanceof SharedWatchlistNotFoundError;

	// SWR keeps the same data when a refresh brings nothing new, so this runs
	// once per load, and again only if a background refresh changed the list.
	useEffect(() => {
		if (isNotFound) {
			removeEntry(shareId);
			return;
		}
		if (!data || ownShareId === undefined || ownShareId === shareId) return;
		recordVisit({
			shareId,
			name: data.name,
			filmCount: data.films.length,
			posterPaths: data.films.slice(0, MAX_POSTERS).map(film => film.posterPath),
		});
	}, [data, isNotFound, ownShareId, shareId]);

	const statusByFilmId = useMemo(
		() => new Map(watchlist.map(entry => [entry.filmId, watchStatusOf(entry)])),
		[watchlist]
	);

	const changeStatus = useCallback(
		(entry: WatchlistEntry, next: WatchStatus | undefined) => setWatchStatus(entry.filmId, next, () => ownEntryFromShared(entry)),
		[setWatchStatus]
	);

	// Chosen once the list arrives and held for the visit, so a refreshed list
	// can't switch the page out from under the visitor.
	const [mode, setMode] = useState<SharedMode | null>(null);
	if (films && mode === null) {
		setMode(films.length <= FEW_UNWATCHED_MAX ? 'few' : 'many');
	}

	let content: ReactNode;
	if (isNotFound) {
		content = (
			<div className={styles.message}>
				<p>This link doesn’t work. Check you have the whole address.</p>
				{ownWatchlistLink && <Link href={ownWatchlistLink.href} className={styles.link}>{ownWatchlistLink.label}</Link>}
			</div>
		);
	} else if (!films && error) {
		content = (
			<div className={styles.message}>
				<p>The watchlist couldn’t be loaded.</p>
				<Button onClick={() => mutate()}>Retry</Button>
			</div>
		);
	} else if (!films) {
		content = <LoadingIndicator />;
	} else if (films.length === 0) {
		content = <p className={styles.message}>There’s nothing unwatched on this list right now.</p>;
	} else if (mode === 'few') {
		content = (
			<>
				<WatchlistHomeHeading unwatchedCount={films.length} />
				<WatchlistGrid entries={fewEntries} onStatusChange={changeStatus} statusByFilmId={statusByFilmId} upvotes={upvotes} />
			</>
		);
	} else {
		content = (
			<SharedWatchlistFiltered
				shareId={shareId}
				films={films}
				tones={tones}
				statusByFilmId={statusByFilmId}
				onStatusChange={changeStatus}
				upvotes={upvotes}
			/>
		);
	}

	return (
		<>
			{content}
			{upvotePrompt && <SignInPromptDialog {...upvotePrompt} />}
		</>
	);
}
