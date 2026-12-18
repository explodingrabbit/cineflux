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
import type { WatchStatusControlsVariant } from './WatchStatusControls';

type WatchlistGridProps = {
	entries: WatchlistEntry[];
	// Only used to pick which mood/genre tags each card shows — filtering
	// itself is the caller's job.
	filters?: WatchlistFilters;
	// Keeping a just-watched film in `entries` is the caller's job.
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
	// For entries that aren't the visitor's own: each card's status is looked
	// up here instead (absent: not on their watchlist), and its control is
	// the bookmark rather than the eye.
	statusByFilmId?: ReadonlyMap<number, WatchStatus>;
};

// Memoised as well as its items: re-running the map alone, for items that
// then all bail out, is a noticeable cost on a large list. For the same
// reason the items are memoised apart from the hover panel's film, which
// changes with every card hovered.
export default memo(function WatchlistGrid({
	entries,
	filters = NO_FILTERS,
	onStatusChange,
	statusByFilmId,
}: WatchlistGridProps) {
	const { highlighted, onHighlightChange } = useHoverPanelFilm();

	const items = useMemo(
		() => entries.map((entry, index) => {
			let status: WatchStatus | undefined;
			let statusVariant: WatchStatusControlsVariant;
			if (statusByFilmId) {
				status = statusByFilmId.get(entry.filmId);
				statusVariant = 'bookmark';
			} else {
				status = watchStatusOf(entry);
				statusVariant = 'watched';
			}
			return (
				<WatchlistGridItem
					key={entry.filmId}
					entry={entry}
					status={status}
					statusVariant={statusVariant}
					moodFilter={filters.mood}
					genreFilter={filters.genre}
					priority={index < FILM_GRID_PRIORITY_COUNT}
					onStatusChange={onStatusChange}
					onHighlightChange={onHighlightChange}
				/>
			);
		}),
		[entries, statusByFilmId, filters.mood, filters.genre, onStatusChange, onHighlightChange]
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
	status: WatchStatus | undefined;
	statusVariant: WatchStatusControlsVariant;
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
	status,
	statusVariant,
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
				status={status}
				statusVariant={statusVariant}
				onStatusChange={handleStatusChange}
			/>
		</li>
	);
});
