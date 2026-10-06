'use client';

import { useMemo, useState } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useRevealList } from '@/lib/hooks/useRevealList';
import {
	EMPTY_PROVIDER_FILTER,
	pickedMoodLabels,
	type GenreFilter,
	type MoodFilter,
	type ProviderFilter,
	type QueueSortMode,
	type WatchlistEntry,
} from '@/lib/watchlist';
import { deriveWatchlistQueue } from '@/lib/watchlist/queue';
import FilmGridCard from './FilmGridCard';
import { matchedRowTags } from './FilmRow';
import ShowMoreButton from './ShowMoreButton';
import WatchlistSearchSortBar from './WatchlistSearchSortBar';
import styles from './WatchlistResultsSection.module.css';

const PAGE_SIZE = 12;

// Stable identity across renders — deriveWatchlistQueue takes this to know
// which watched entries are mid-undo-window (see WatchlistPanel), a concept
// this read-only grid has no equivalent of.
const EMPTY_PENDING_WATCHED_IDS: Set<number> = new Set();
const EMPTY_GENRE_FILTER: GenreFilter = [];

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

	// Remounts (resetting pagination to page 1) whenever the filters, search,
	// or sort change — a stale "page 3" of a now completely different
	// filtered set reads as broken.
	const paginationKey = `${pickedMoodLabels(moodFilter).join(',')}|${genreFilter.join(',')}|${providerFilter.enabled}:${providerFilter.ids.join(',')}|${debouncedSearchQuery}|${sortMode}`;

	return (
		<section className={styles.section}>
			<WatchlistSearchSortBar
				id="watchlist-results-search"
				searchQuery={searchQuery}
				onSearchChange={setSearchQuery}
				queueBeforeSearchCount={queueBeforeSearch.length}
				matchCount={queue.length}
				totalCount={watchlist.length}
				sortMode={sortMode}
				onSortChange={setSortMode}
			/>
			<PaginatedGrid key={paginationKey} queue={queue} moodFilter={moodFilter} genreFilter={genreFilter} />
		</section>
	);
}

type PaginatedGridProps = {
	queue: WatchlistEntry[];
	moodFilter: MoodFilter;
	genreFilter: GenreFilter;
};

function PaginatedGrid({ queue, moodFilter, genreFilter }: PaginatedGridProps) {
	const { visible, hiddenCount, reveal } = useRevealList(queue, () => false, PAGE_SIZE, PAGE_SIZE);

	if (queue.length === 0) {
		return <p className={styles.empty}>No films match. Try a different search or filter.</p>;
	}

	return (
		<>
			<ul className={styles.grid}>
				{visible.map(entry => (
					<li key={entry.filmId}>
						<FilmGridCard
							href={buildFilmPath(entry.filmId, entry.title)}
							posterPath={entry.posterPath}
							title={entry.title}
							year={entry.year}
							runtime={entry.runtime}
							tags={matchedRowTags(entry, moodFilter, genreFilter)}
						/>
					</li>
				))}
			</ul>
			<div className={styles.footer}>
				<span className={styles.counter}>Showing {visible.length} of {queue.length}</span>
				<ShowMoreButton hiddenCount={hiddenCount} step={PAGE_SIZE} onClick={reveal} />
				{hiddenCount > 0 && <p className={styles.hint}>Too many? Pick another filter to narrow these down.</p>}
			</div>
		</>
	);
}
