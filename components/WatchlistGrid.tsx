import { memo, useCallback, useMemo } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import {
	EMPTY_GENRE_FILTER,
	EMPTY_MOOD_FILTER,
	watchStatusOf,
	type GenreFilter,
	type MoodFilter,
	type WatchlistEntry,
	type WatchStatus,
} from '@/lib/watchlist';
import FilmGrid, { FILM_GRID_PRIORITY_COUNT } from './FilmGrid';
import FilmGridCard from './FilmGridCard';
import { matchedRowTags } from './FilmRow';

type WatchlistGridProps = {
	entries: WatchlistEntry[];
	// Only used to pick which mood/genre tags each card shows — filtering
	// itself is the caller's job. Both default to "off."
	moodFilter?: MoodFilter;
	genreFilter?: GenreFilter;
	// Keeping a just-watched film in `entries` is the caller's job.
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Memoised as well as its items: re-running the map alone, for items that
// then all bail out, is a noticeable cost on a large list.
export default memo(function WatchlistGrid({
	entries,
	moodFilter = EMPTY_MOOD_FILTER,
	genreFilter = EMPTY_GENRE_FILTER,
	onStatusChange,
}: WatchlistGridProps) {
	return (
		<FilmGrid>
			{entries.map((entry, index) => (
				<WatchlistGridItem
					key={entry.filmId}
					entry={entry}
					moodFilter={moodFilter}
					genreFilter={genreFilter}
					priority={index < FILM_GRID_PRIORITY_COUNT}
					onStatusChange={onStatusChange}
				/>
			))}
		</FilmGrid>
	);
});

type WatchlistGridItemProps = {
	entry: WatchlistEntry;
	moodFilter: MoodFilter;
	genreFilter: GenreFilter;
	priority: boolean;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Memoised so a change to one entry, or a re-render of the page around the
// grid, doesn't re-render every card. That relies on entries keeping their
// identity until they change and onStatusChange keeping its identity.
const WatchlistGridItem = memo(function WatchlistGridItem({
	entry,
	moodFilter,
	genreFilter,
	priority,
	onStatusChange,
}: WatchlistGridItemProps) {
	const tags = useMemo(() => matchedRowTags(entry, moodFilter, genreFilter), [entry, moodFilter, genreFilter]);
	const handleStatusChange = useCallback(
		(next: WatchStatus | undefined) => onStatusChange(entry, next),
		[entry, onStatusChange]
	);

	return (
		<li>
			<FilmGridCard
				href={buildFilmPath(entry.filmId, entry.title)}
				posterPath={entry.posterPath}
				title={entry.title}
				year={entry.year}
				runtime={entry.runtime}
				tags={tags}
				priority={priority}
				status={watchStatusOf(entry)}
				statusVariant="watched"
				onStatusChange={handleStatusChange}
			/>
		</li>
	);
});
