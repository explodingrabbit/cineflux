'use client';

import { useMemo, useState } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import {
	EMPTY_PROVIDER_FILTER,
	type GenreFilter,
	type MoodFilter,
	type ProviderFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { deriveWatchlistQueue } from '@/lib/watchlist/queue';
import FilmGridCard from './FilmGridCard';
import { matchedRowTags } from './FilmRow';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

// Stable identity across renders — deriveWatchlistQueue takes this to know
// which watched entries are mid-undo-window (see WatchlistPanel), a concept
// this read-only grid has no equivalent of.
const EMPTY_PENDING_WATCHED_IDS: Set<number> = new Set();
const EMPTY_GENRE_FILTER: GenreFilter = [];

// Matches .grid's own widest breakpoint (WatchlistResultsSection.module.css)
// — this many cards are already on screen at first paint, so they skip lazy
// loading rather than waiting their turn behind the rest of a long,
// unpaginated result set.
const PRIORITY_CARD_COUNT = 6;

type WatchlistResultsSectionProps = {
	watchlist: WatchlistEntry[];
	moodFilter: MoodFilter;
	// Both default to "off" — a caller that only ever filters by mood (the
	// old behavior) doesn't need to pass either.
	genreFilter?: GenreFilter;
	providerFilter?: ProviderFilter;
};

export default function WatchlistResultsSection({
	watchlist,
	moodFilter,
	genreFilter = EMPTY_GENRE_FILTER,
	providerFilter = EMPTY_PROVIDER_FILTER,
}: WatchlistResultsSectionProps) {
	const [sortMode, setSortMode] = useState<QueueSortMode>('best');
	const [searchQuery, setSearchQuery] = useState('');
	// Same reasoning as WatchlistSearchSortBar's other owner, WatchlistPanel:
	// the input itself stays bound to the raw, instant value so typing never
	// feels laggy — only the actual filtering below reacts to the debounced
	// value.
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);

	const { queue, queueBeforeSearch } = useMemo(
		() => deriveWatchlistQueue(watchlist, moodFilter, genreFilter, debouncedSearchQuery, sortMode, EMPTY_PENDING_WATCHED_IDS, providerFilter),
		[watchlist, moodFilter, genreFilter, providerFilter, debouncedSearchQuery, sortMode]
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
							/>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
