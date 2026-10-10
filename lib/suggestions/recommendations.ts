import type { RawRecommendation } from '@/lib/tmdb/recommendations';
import { isEligibleTmdbFilm } from './tmdb-ranking';
import type { RecommendedFilm } from './types';

export type CurateRecommendationsOptions = {
	seedFilmId: number;
	// Injectable for deterministic tests; defaults to the real current date.
	today?: Date;
};

// Drops ineligible films (see isEligibleTmdbFilm) but keeps TMDB's own
// order — ranking happens client-side, across every seed's list at once
// (see mergeSuggestions). Pure, so it's unit-testable without mocks.
export function curateRecommendations(
	raw: RawRecommendation[],
	{ seedFilmId, today = new Date() }: CurateRecommendationsOptions
): RecommendedFilm[] {
	const todayStr = today.toISOString().slice(0, 10);

	return raw
		.filter(film => isEligibleTmdbFilm(film, seedFilmId, todayStr))
		.map(film => ({
			id: film.id,
			title: film.title!,
			release_year: film.release_date!.slice(0, 4),
			poster_path: film.poster_path!,
			vote_average: film.vote_average,
			vote_count: film.vote_count,
		}));
}
