// TMDB-data ranking/eligibility rules shared by the People generator
// (server) and the landing page's watchlist suggestions (client) — kept
// out of generators/people.ts since that module is server-only.

// Weighted-rating (IMDB-style Bayesian average) inputs — unbenchmarked
// starting guesses; see plans/people-tab-plan.md's "Open questions". Keep
// as named constants so they're easy to find and retune.
export const WEIGHTED_RATING_MIN_VOTES = 300; // m
export const WEIGHTED_RATING_GLOBAL_MEAN = 6.4; // C

// TMDB's genre id for "TV Movie" in its movie genre list.
export const TV_MOVIE_GENRE_ID = 10770;

// IMDB-style Bayesian weighted rating: pulls a low-vote-count film's
// average toward the global mean, so a handful-of-votes 9.0 doesn't
// outrank a well-attested 7.8, and keeps obscure/short films out of the
// top slots without a per-film runtime lookup.
export const weightedRating = (voteAverage: number, voteCount: number): number => {
	const v = voteCount;
	const m = WEIGHTED_RATING_MIN_VOTES;
	return (v / (v + m)) * voteAverage + (m / (v + m)) * WEIGHTED_RATING_GLOBAL_MEAN;
};

// The fields isEligibleTmdbFilm reads — shared by every TMDB movie-list
// shape it's applied to (a person's crew credits, a film's recommendations).
export type TmdbFilmEligibilityFields = {
	id: number;
	title?: string;
	release_date?: string;
	poster_path?: string | null;
	genre_ids?: number[];
	adult: boolean;
};

// Whether a TMDB movie-list entry is worth suggesting at all. `today` is a
// YYYY-MM-DD string, compared lexically against release_date.
export const isEligibleTmdbFilm = (film: TmdbFilmEligibilityFields, seedFilmId: number, today: string): boolean => {
	if (film.id === seedFilmId) return false;
	if (film.adult) return false;
	if (!film.title) return false;
	// No poster_path so the client's title-search fallback in
	// useResolvedPathFilms never triggers for these (every other field
	// here is already TMDB-sourced and exact).
	if (!film.poster_path) return false;
	// Unreleased films exist in TMDB with zero votes, which would
	// otherwise sort oddly via the weighted rating.
	if (!film.release_date || film.release_date > today) return false;
	if (film.genre_ids?.includes(TV_MOVIE_GENRE_ID)) return false;
	return true;
};
