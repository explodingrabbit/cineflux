import { memo, useCallback, useMemo, type ReactNode } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useHoverPanelFilm, useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import { NO_UPVOTES, type FilmUpvotes, type UpvotesState } from '@/lib/hooks/useUpvotes';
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
import UpvoteToggle from './UpvoteToggle';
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
	// Given, each card shows its film's upvotes, and a signed-in viewer can
	// toggle their own.
	upvotes?: UpvotesState;
};

const UPVOTE_FAILED = 'Couldn’t save your upvote';

// Memoised as well as its items: re-running the map alone, for items that
// then all bail out, is a noticeable cost on a large list. For the same
// reason the items are memoised apart from the hover panel's film, which
// changes with every card hovered.
export default memo(function WatchlistGrid({
	entries,
	filters = NO_FILTERS,
	onStatusChange,
	statusByFilmId,
	upvotes,
}: WatchlistGridProps) {
	const { highlighted, onHighlightChange } = useHoverPanelFilm();
	const upvotesByFilm = upvotes?.upvotes;
	const onToggleUpvote = upvotes?.canUpvote ? upvotes.toggleUpvote : undefined;
	const failedUpvoteFilmId = upvotes?.failedFilmId;

	const items = useMemo(
		() => entries.map((entry, index) => {
			let status: WatchStatus | undefined;
			let statusVariant: WatchStatusControlsVariant;
			if (statusByFilmId) {
				status = statusByFilmId.get(entry.filmId);
				statusVariant = 'full';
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
					showsUpvotes={!!upvotesByFilm}
					upvotes={upvotesByFilm?.[entry.filmId] ?? NO_UPVOTES}
					onToggleUpvote={onToggleUpvote}
					hasUpvoteFailed={failedUpvoteFilmId === entry.filmId}
				/>
			);
		}),
		[entries, statusByFilmId, filters.mood, filters.genre, onStatusChange, onHighlightChange, upvotesByFilm, onToggleUpvote, failedUpvoteFilmId]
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
	showsUpvotes: boolean;
	upvotes: FilmUpvotes;
	onToggleUpvote?: (filmId: number) => void;
	hasUpvoteFailed: boolean;
};

// Memoised so a change to one entry, or a re-render of the page around the
// grid, doesn't re-render every card. That relies on entries and each film's
// upvotes keeping their identity until they change, and on onStatusChange and
// onToggleUpvote keeping theirs.
const WatchlistGridItem = memo(function WatchlistGridItem({
	entry,
	status,
	statusVariant,
	moodFilter,
	genreFilter,
	priority,
	onStatusChange,
	onHighlightChange,
	showsUpvotes,
	upvotes,
	onToggleUpvote,
	hasUpvoteFailed,
}: WatchlistGridItemProps) {
	const tags = useMemo(() => matchedRowTags(entry, moodFilter, genreFilter), [entry, moodFilter, genreFilter]);
	const handleStatusChange = useCallback(
		(next: WatchStatus | undefined) => onStatusChange(entry, next),
		[entry, onStatusChange]
	);
	const hoverPanelTrigger = useHoverPanelTrigger(entry.filmId, undefined, onHighlightChange);
	const handleToggleUpvote = useCallback(() => onToggleUpvote?.(entry.filmId), [entry.filmId, onToggleUpvote]);

	let upvoteToggle: ReactNode;
	if (showsUpvotes) {
		upvoteToggle = (
			<UpvoteToggle
				title={entry.title}
				count={upvotes.count}
				mine={upvotes.mine}
				onToggle={onToggleUpvote ? handleToggleUpvote : undefined}
				error={hasUpvoteFailed ? UPVOTE_FAILED : undefined}
			/>
		);
	}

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
				topLeftControl={upvoteToggle}
			/>
		</li>
	);
});
