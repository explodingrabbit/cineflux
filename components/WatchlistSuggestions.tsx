import { memo, useMemo } from 'react';
import { suggestionReason, type WatchlistSuggestion } from '@/lib/suggestions/watchlist-suggestions';
import type { WatchlistEntry, WatchStatus } from '@/lib/watchlist';
import type { ResolvedPathFilm } from './PathFilmCard';
import PathSection from './PathSection';
import styles from './WatchlistSuggestions.module.css';

type WatchlistSuggestionsProps = {
	suggestions: WatchlistSuggestion[];
	isLoading: boolean;
	onStatusChange: (film: ResolvedPathFilm, next: WatchStatus | undefined, fullEntry?: WatchlistEntry) => void;
};

// The landing page's Suggested row, below the watchlist grid.
// Shows a loader under its header while fetching, but renders nothing on
// error or with no suggestions — the page is complete without it.
function WatchlistSuggestions({ suggestions, isLoading, onStatusChange }: WatchlistSuggestionsProps) {
	const films: ResolvedPathFilm[] = useMemo(() => suggestions.map(suggestion => ({
		id: suggestion.film.id,
		title: suggestion.film.title,
		release_year: suggestion.film.release_year,
		poster_path: suggestion.film.poster_path,
		reason: suggestionReason(suggestion),
	})), [suggestions]);

	if (!isLoading && suggestions.length === 0) return null;

	return (
		<section id="suggested" className={styles.section} aria-labelledby="watchlist-suggestions-heading">
			<PathSection
				eyebrow="Suggested"
				title="More like the films on your list"
				titleId="watchlist-suggestions-heading"
				headingLevel={2}
				explanation="Check again tomorrow for different suggestions."
				films={films}
				isLoading={isLoading}
				onStatusChange={onStatusChange}
			/>
		</section>
	);
}

export default memo(WatchlistSuggestions);
