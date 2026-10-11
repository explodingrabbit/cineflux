import { buildFilmPath } from '@/lib/film-routes';
import { EMPTY_MOOD_FILTER, type GenreFilter, type MoodFilter, type WatchlistEntry } from '@/lib/watchlist';
import FilmGrid, { FILM_GRID_PRIORITY_COUNT } from './FilmGrid';
import FilmGridCard from './FilmGridCard';
import { matchedRowTags } from './FilmRow';

const EMPTY_GENRE_FILTER: GenreFilter = [];

type WatchlistGridProps = {
	entries: WatchlistEntry[];
	// Only used to pick which mood/genre tags each card shows — filtering
	// itself is the caller's job. Both default to "off."
	moodFilter?: MoodFilter;
	genreFilter?: GenreFilter;
	// Just "flip it" — keeping a just-watched film in `entries` is the
	// caller's job (see useGridWatchedToggle).
	onToggleWatched: (filmId: number) => void;
};

// Watchlist entries as a FilmGrid of FilmGridCards, each with its own
// mark-watched toggle — the landing page's results grid, shared by
// ReturningUserHome (via WatchlistResultsSection) and SmallWatchlistHome.
export default function WatchlistGrid({
	entries,
	moodFilter = EMPTY_MOOD_FILTER,
	genreFilter = EMPTY_GENRE_FILTER,
	onToggleWatched,
}: WatchlistGridProps) {
	return (
		<FilmGrid>
			{entries.map((entry, index) => (
				<li key={entry.filmId}>
					<FilmGridCard
						href={buildFilmPath(entry.filmId, entry.title)}
						posterPath={entry.posterPath}
						title={entry.title}
						year={entry.year}
						runtime={entry.runtime}
						tags={matchedRowTags(entry, moodFilter, genreFilter)}
						priority={index < FILM_GRID_PRIORITY_COUNT}
						status={entry.watchedAt ? 'watched' : 'toWatch'}
						statusVariant="watched"
						onStatusChange={() => onToggleWatched(entry.filmId)}
					/>
				</li>
			))}
		</FilmGrid>
	);
}
