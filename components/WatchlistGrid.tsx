import { memo, useCallback, useMemo, type ReactNode } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { useAnchorName, useHoverPanelFilm, useHoverPanelTrigger, type HoverPanelChangeHandler } from '@/lib/hooks/useFilmHoverPanel';
import { previewLinkProps, useFilmPreview, type OpenFilmPreviewHandler } from '@/lib/hooks/useFilmPreview';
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
import FilmPreviewLayer from './FilmPreviewLayer';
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
	// Given, each card shows its film's upvotes and a toggle for the viewer's
	// own.
	upvotes?: UpvotesState;
};

const UPVOTE_FAILED = 'Couldn’t save your upvote';

const statusFor = (entry: WatchlistEntry, statusByFilmId: ReadonlyMap<number, WatchStatus> | undefined) =>
	statusByFilmId ? statusByFilmId.get(entry.filmId) : watchStatusOf(entry);

// Memoised as well as its items: re-running the map alone, for items that
// then all bail out, is a noticeable cost on a large list. For the same
// reason the items are memoised apart from the hover panel's film, which
// changes with every card hovered, and the previewed film. Clicking a card
// previews its film, with the card's own status and upvote handlers.
export default memo(function WatchlistGrid({
	entries,
	filters = NO_FILTERS,
	onStatusChange,
	statusByFilmId,
	upvotes,
}: WatchlistGridProps) {
	const { highlighted, onHighlightChange, holdOff } = useHoverPanelFilm();
	const { preview, shown: shownPreview, isClosing: isPreviewClosing, open: openPreview, close: closePreview, closed: previewClosed } = useFilmPreview(holdOff);
	const panelFilmId = preview?.mode === 'panel' ? preview.filmId : null;
	const upvotesByFilm = upvotes?.upvotes;
	const onToggleUpvote = upvotes?.toggleUpvote;
	const failedUpvoteFilmId = upvotes?.failedFilmId;

	const items = useMemo(
		() => entries.map((entry, index) => {
			const statusVariant: WatchStatusControlsVariant = statusByFilmId ? 'full' : 'watched';
			return (
				<WatchlistGridItem
					key={entry.filmId}
					entry={entry}
					status={statusFor(entry, statusByFilmId)}
					statusVariant={statusVariant}
					moodFilter={filters.mood}
					genreFilter={filters.genre}
					priority={index < FILM_GRID_PRIORITY_COUNT}
					onStatusChange={onStatusChange}
					onHighlightChange={onHighlightChange}
					onOpenPreview={openPreview}
					isPreviewed={panelFilmId === entry.filmId}
					showsUpvotes={!!upvotesByFilm}
					upvotes={upvotesByFilm?.[entry.filmId] ?? NO_UPVOTES}
					onToggleUpvote={onToggleUpvote}
					hasUpvoteFailed={failedUpvoteFilmId === entry.filmId && preview?.filmId !== entry.filmId}
				/>
			);
		}),
		[entries, statusByFilmId, filters.mood, filters.genre, onStatusChange, onHighlightChange, openPreview, panelFilmId, upvotesByFilm, onToggleUpvote, failedUpvoteFilmId, preview?.filmId]
	);

	// Closes along with its card, e.g. when a filter or a status change takes
	// the film out of the grid.
	const previewEntry = shownPreview ? entries.find(entry => entry.filmId === shownPreview.filmId) : undefined;
	let previewLayer: ReactNode = null;
	if (shownPreview && previewEntry) {
		let upvote;
		if (upvotesByFilm && onToggleUpvote) {
			const filmUpvotes = upvotesByFilm[previewEntry.filmId] ?? NO_UPVOTES;
			upvote = {
				count: filmUpvotes.count,
				mine: filmUpvotes.mine,
				onToggle: () => onToggleUpvote(previewEntry.filmId),
				error: failedUpvoteFilmId === previewEntry.filmId ? UPVOTE_FAILED : undefined,
			};
		}
		previewLayer = (
			<FilmPreviewLayer
				preview={shownPreview}
				film={{ id: previewEntry.filmId, title: previewEntry.title, year: previewEntry.year, posterPath: previewEntry.posterPath }}
				status={statusFor(previewEntry, statusByFilmId)}
				onStatusChange={next => onStatusChange(previewEntry, next)}
				upvote={upvote}
				onClose={closePreview}
				isClosing={isPreviewClosing}
				onClosed={previewClosed}
			/>
		);
	}

	return (
		<>
			<FilmGrid>{items}</FilmGrid>
			<FilmHoverPanel highlighted={preview ? null : highlighted} />
			{previewLayer}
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
	onOpenPreview: OpenFilmPreviewHandler;
	// Its preview is open beside it.
	isPreviewed: boolean;
	showsUpvotes: boolean;
	upvotes: FilmUpvotes;
	onToggleUpvote?: (filmId: number) => void;
	hasUpvoteFailed: boolean;
};

// Memoised so a change to one entry, or a re-render of the page around the
// grid, doesn't re-render every card. That relies on entries and each film's
// upvotes keeping their identity until they change, and on onStatusChange,
// onOpenPreview and onToggleUpvote keeping theirs.
const WatchlistGridItem = memo(function WatchlistGridItem({
	entry,
	status,
	statusVariant,
	moodFilter,
	genreFilter,
	priority,
	onStatusChange,
	onHighlightChange,
	onOpenPreview,
	isPreviewed,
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
	const anchorName = useAnchorName();
	const hoverPanelTrigger = useHoverPanelTrigger(entry.filmId, undefined, onHighlightChange, anchorName);
	const linkProps = useMemo(
		() => previewLinkProps(entry.filmId, link => onOpenPreview(entry.filmId, anchorName, link)),
		[entry.filmId, anchorName, onOpenPreview]
	);
	const handleToggleUpvote = useCallback(() => onToggleUpvote?.(entry.filmId), [entry.filmId, onToggleUpvote]);

	let upvoteToggle: ReactNode;
	if (showsUpvotes) {
		upvoteToggle = (
			<UpvoteToggle
				title={entry.title}
				count={upvotes.count}
				mine={upvotes.mine}
				onToggle={handleToggleUpvote}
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
				linkProps={linkProps}
				isHighlighted={isPreviewed}
				topLeftControl={upvoteToggle}
			/>
		</li>
	);
});
