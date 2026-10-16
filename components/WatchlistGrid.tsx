import { buildFilmPath } from '@/lib/film-routes';
import { EMPTY_GENRE_FILTER, EMPTY_MOOD_FILTER, type GenreFilter, type MoodFilter, type WatchlistEntry, type WatchStatus } from '@/lib/watchlist';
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

export default function WatchlistGrid({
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
}

type WatchlistGridItemProps = {
	entry: WatchlistEntry;
	moodFilter: MoodFilter;
	genreFilter: GenreFilter;
	priority: boolean;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

function WatchlistGridItem({ entry, moodFilter, genreFilter, priority, onStatusChange }: WatchlistGridItemProps) {
	return (
		<li>
			<FilmGridCard
				href={buildFilmPath(entry.filmId, entry.title)}
				posterPath={entry.posterPath}
				title={entry.title}
				year={entry.year}
				runtime={entry.runtime}
				tags={matchedRowTags(entry, moodFilter, genreFilter)}
				priority={priority}
				status={entry.watchedAt ? 'watched' : 'toWatch'}
				statusVariant="watched"
				onStatusChange={next => onStatusChange(entry, next)}
			/>
		</li>
	);
}
