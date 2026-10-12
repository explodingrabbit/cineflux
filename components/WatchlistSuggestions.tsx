import { buildFilmPath } from '@/lib/film-routes';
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
import Tag from './Tag';
import styles from './WatchlistSuggestions.module.css';

type WatchlistSuggestionsProps = {
	seeds: SeedRef[];
	suggestions: WatchlistSuggestion[];
	isLoading: boolean;
	watchStatus: (filmId: number) => WatchStatus | undefined;
	onStatusChange: (film: RecommendedFilm, next: WatchStatus | undefined) => void;
};

function SuggestionCaption({ suggestion }: { suggestion: WatchlistSuggestion }) {
	const reason = suggestionReason(suggestion);
	if (reason.kind === 'single') return <>Because you added {reason.title}</>;
	return (
		<span title={suggestion.seeds.map(seed => seed.title).join(', ')}>
			<Tag size="sm">Fits {reason.count} of your films</Tag>
		</span>
	);
}

// The small-watchlist landing page's Suggested row (see SmallWatchlistHome).
// Shows a loader under its header while fetching, but renders nothing on
// error or with no suggestions — the page is complete without it.
export default function WatchlistSuggestions({ seeds, suggestions, isLoading, watchStatus, onStatusChange }: WatchlistSuggestionsProps) {
	if (!isLoading && suggestions.length === 0) return null;

	return (
		<section className={styles.section} aria-labelledby="watchlist-suggestions-heading">
			<div className={styles.header}>
				<span className={styles.eyebrow}>Suggested</span>
				<h2 id="watchlist-suggestions-heading" className={styles.title}>More like the films on your list</h2>
				<p className={styles.subtitle}>
					{seeds.length === 1 ? `Based on ${seeds[0].title}` : `Based on the ${seeds.length} films you've added`}
				</p>
			</div>
			{isLoading ? (
				<LoadingIndicator />
			) : (
				<FilmGrid>
					{suggestions.map(suggestion => (
						<li key={suggestion.film.id}>
							<FilmGridCard
								href={buildFilmPath(suggestion.film.id, suggestion.film.title)}
								posterPath={suggestion.film.poster_path}
								title={suggestion.film.title}
								year={Number(suggestion.film.release_year)}
								caption={<SuggestionCaption suggestion={suggestion} />}
								status={watchStatus(suggestion.film.id)}
								statusVariant="full"
								onStatusChange={next => onStatusChange(suggestion.film, next)}
							/>
						</li>
					))}
				</FilmGrid>
			)}
		</section>
	);
}
