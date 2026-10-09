'use client';

import { useMemo, useState } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import {
	type GenreFilter,
	type MoodFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { deriveSearchedSortedQueue } from '@/lib/watchlist/queue';
import FilmGridCard from './FilmGridCard';
import { matchedRowTags } from './FilmRow';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

const EMPTY_GENRE_FILTER: GenreFilter = [];

// Matches .grid's own widest breakpoint (WatchlistResultsSection.module.css)
// — this many cards are already on screen at first paint, so they skip lazy
// loading rather than waiting their turn behind the rest of a long,
// unpaginated result set.
const PRIORITY_CARD_COUNT = 6;

type WatchlistResultsSectionProps = {
	watchlist: WatchlistEntry[];
	moodFilter: MoodFilter;
	// Defaults to "off" — a caller that only ever filters by mood (the old
	// behavior) doesn't need to pass it.
	genreFilter?: GenreFilter;
	// Mood/genre/provider-filtered already, by the caller — see
	// deriveFilteredWatchlistQueue. This grid only ever needs to search and
	// sort it further, so it doesn't re-derive the same filtered set itself.
	queueBeforeSearch: WatchlistEntry[];
	// A film marked watched through this grid's own checkbox stays in
	// queueBeforeSearch — the caller owns the pending-ids set that keeps it
	// there — so this callback is just "flip it," not "remove it."
	onToggleWatched: (filmId: number) => void;
};

export default function WatchlistResultsSection({
	watchlist,
	moodFilter,
	genreFilter = EMPTY_GENRE_FILTER,
	queueBeforeSearch,
	onToggleWatched,
}: WatchlistResultsSectionProps) {
	const [sortMode, setSortMode] = useState<QueueSortMode>('best');
	const [searchQuery, setSearchQuery] = useState('');
	// Same reasoning as WatchlistSearchSortBar's other owner, WatchlistPanel:
	// the input itself stays bound to the raw, instant value so typing never
	// feels laggy — only the actual filtering below reacts to the debounced
	// value.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);

	const { queue } = useMemo(
		() => deriveSearchedSortedQueue(queueBeforeSearch, moodFilter, debouncedSearchQuery, sortMode),
		[queueBeforeSearch, moodFilter, debouncedSearchQuery, sortMode]
	);

	return (
		<section className={styles.section}>
			<WatchlistSearchSortBar
				searchQuery={searchQuery}
				onSearchChange={setSearchQuery}
				queueBeforeSearchCount={queueBeforeSearch.length}
				matchCount={queue.length}
				totalCount={watchlist.length}
				sortMode={sortMode}
				onSortChange={setSortMode}
			/>
			{queue.length === 0 ? (
				<p className={styles.empty}>No films match. Try a different search or filter.</p>
			) : (
				<ul className={styles.grid}>
					{queue.map((entry, index) => (
						<li key={entry.filmId}>
							<FilmGridCard
								href={buildFilmPath(entry.filmId, entry.title)}
								posterPath={entry.posterPath}
								title={entry.title}
								year={entry.year}
								runtime={entry.runtime}
								tags={matchedRowTags(entry, moodFilter, genreFilter)}
								priority={index < PRIORITY_CARD_COUNT}
								watched={Boolean(entry.watchedAt)}
								onToggleWatched={() => onToggleWatched(entry.filmId)}
							/>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
