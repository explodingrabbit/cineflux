import { memo, useCallback, useMemo } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useHoverPanelFilm, useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import {
	NO_FILTERS,
	watchStatusOf,
	type GenreFilter,
	type MoodFilter,
	type WatchlistEntry,
	type WatchlistFilters,
	type WatchStatus,
} from '@/lib/watchlist';
import FilmGrid, { FILM_GRID_PRIORITY_COUNT } from './FilmGrid';
import FilmGridCard from './FilmGridCard';
import { FilmHoverPanel } from './FilmHoverPanel';
import { matchedRowTags } from './FilmRow';

type WatchlistGridProps = {
	entries: WatchlistEntry[];
	// Only used to pick which mood/genre tags each card shows — filtering
	// itself is the caller's job.
	filters?: WatchlistFilters;
	// Keeping a just-watched film in `entries` is the caller's job.
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Memoised as well as its items: re-running the map alone, for items that
// then all bail out, is a noticeable cost on a large list. For the same
// reason the items are memoised apart from the hover panel's film, which
// changes with every card hovered.
export default memo(function WatchlistGrid({
	entries,
	filters = NO_FILTERS,
	onStatusChange,
}: WatchlistGridProps) {
	const { highlighted, onHighlightChange } = useHoverPanelFilm();

	const items = useMemo(
		() => entries.map((entry, index) => (
			<WatchlistGridItem
				key={entry.filmId}
				entry={entry}
				moodFilter={filters.mood}
				genreFilter={filters.genre}
				priority={index < FILM_GRID_PRIORITY_COUNT}
				onStatusChange={onStatusChange}
				onHighlightChange={onHighlightChange}
			/>
		)),
		[entries, filters.mood, filters.genre, onStatusChange, onHighlightChange]
	);

	return (
		<>
			<FilmGrid>{items}</FilmGrid>
			<FilmHoverPanel highlighted={highlighted} />
		</>
	);
});

type WatchlistGridItemProps = {
	entry: WatchlistEntry;
	moodFilter: MoodFilter;
	genreFilter: GenreFilter;
	priority: boolean;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
	onHighlightChange: HoverPanelChangeHandler;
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
	onHighlightChange,
}: WatchlistGridItemProps) {
	const tags = useMemo(() => matchedRowTags(entry, moodFilter, genreFilter), [entry, moodFilter, genreFilter]);
	const handleStatusChange = useCallback(
		(next: WatchStatus | undefined) => onStatusChange(entry, next),
		[entry, onStatusChange]
	);
	const hoverPanelTrigger = useHoverPanelTrigger(entry.filmId, undefined, onHighlightChange);

	return (
		<li>
			<FilmGridCard
				{...hoverPanelTrigger}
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
