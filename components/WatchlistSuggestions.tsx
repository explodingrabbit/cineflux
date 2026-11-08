import { memo, useId } from 'react';
import { buildFilmPath } from '@/lib/film-routes';
import { usePathFilmHighlight } from '@/lib/hooks/usePathFilmHighlight';
import {
	suggestionReason,
	type SeedRef,
	type WatchlistSuggestion,
} from '@/lib/suggestions/watchlist-suggestions';
import type { RecommendedFilm } from '@/lib/suggestions/types';
import type { WatchStatus } from '@/lib/watchlist';
import FilmGrid from './FilmGrid';
import FilmGridCard from './FilmGridCard';
import LoadingIndicator from './LoadingIndicator';
import type { HighlightedPathFilm } from './PathFilmCard';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';
import SectionHeader from './SectionHeader';
import styles from './WatchlistSuggestions.module.css';

type WatchlistSuggestionsProps = {
	seeds: SeedRef[];
	suggestions: WatchlistSuggestion[];
	isLoading: boolean;
	watchStatus: (filmId: number) => WatchStatus | undefined;
	onStatusChange: (film: RecommendedFilm, next: WatchStatus | undefined) => void;
};

type SuggestionItemProps = {
	suggestion: WatchlistSuggestion;
	status: WatchStatus | undefined;
	onStatusChange: (film: RecommendedFilm, next: WatchStatus | undefined) => void;
	onHighlightChange: (highlighted: HighlightedPathFilm | null) => void;
};

function SuggestionItem({ suggestion, status, onStatusChange, onHighlightChange }: SuggestionItemProps) {
	const anchorName = `--pfr-${useId().replace(/:/g, '')}`;
	const { film } = suggestion;

	const handleActiveChange = (active: boolean) => {
		if (active) onHighlightChange({ anchorName, reason: suggestionReason(suggestion) });
		else onHighlightChange(null);
	};

	return (
		<li>
			<FilmGridCard
				href={buildFilmPath(film.id, film.title)}
				posterPath={film.poster_path}
				title={film.title}
				year={Number(film.release_year)}
				status={status}
				statusVariant="full"
				onStatusChange={next => onStatusChange(film, next)}
				anchorName={anchorName}
				onActiveChange={handleActiveChange}
			/>
		</li>
	);
}

// The landing page's Suggested row, below the watchlist grid. Each card's
// reason shows in the reason panel on hover or focus.
// Shows a loader under its header while fetching, but renders nothing on
// error or with no suggestions — the page is complete without it.
function WatchlistSuggestions({ seeds, suggestions, isLoading, watchStatus, onStatusChange }: WatchlistSuggestionsProps) {
	const { highlighted, onHighlightChange } = usePathFilmHighlight();

	if (!isLoading && suggestions.length === 0) return null;

	let subtitle: string;
	if (seeds.length === 1) {
		subtitle = `Based on ${seeds[0].title}`;
	} else if (seeds.every(seed => seed.watched)) {
		subtitle = `Based on the ${seeds.length} films you've watched`;
	} else {
		subtitle = `Based on ${seeds.length} films from your list`;
	}

	return (
		<section id="suggested" className={styles.section} aria-labelledby="watchlist-suggestions-heading">
			<SectionHeader
				eyebrow="Suggested"
				title="More like the films on your list"
				titleId="watchlist-suggestions-heading"
				headingLevel={2}
				subtitle={subtitle}
			/>
			{isLoading ? (
				<LoadingIndicator />
			) : (
				<FilmGrid>
					{suggestions.map(suggestion => (
						<SuggestionItem
							key={suggestion.film.id}
							suggestion={suggestion}
							status={watchStatus(suggestion.film.id)}
							onStatusChange={onStatusChange}
							onHighlightChange={onHighlightChange}
						/>
					))}
				</FilmGrid>
			)}
			<PathFilmReasonPanel highlighted={highlighted} />
		</section>
	);
}

export default memo(WatchlistSuggestions);
