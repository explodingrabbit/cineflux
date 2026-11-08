import type { SearchFilmsResult } from '@/lib/tmdb/search';
import { normalizeTitle } from '@/lib/tmdb/normalize-title';

export type TmdbSearchResult = NonNullable<SearchFilmsResult['results']>[number];

export const findTmdbMatch = async (
	film: { title: string; release_year: string }
): Promise<TmdbSearchResult | undefined> => {
	const res = await fetch(`/api/film/search?q=${encodeURIComponent(film.title)}&year=${film.release_year}`);
	const data: SearchFilmsResult | undefined = await res.json();
	// release_year is not always reliable, so we try to match the title (case/punctuation/quote-insensitive)
	// against either TMDB's display title or its original-language title, instead of filtering by year first.
	const normalizedTitle = normalizeTitle(film.title);
	let match = data?.results?.find(
		result => normalizeTitle(result.title ?? '') === normalizedTitle || normalizeTitle(result.original_title ?? '') === normalizedTitle
	);

	// Some AI suggestions name a film by an alternate title (e.g. a regional release title) that
	// shares no text with TMDB's title or original_title at all. When TMDB's own search narrows the
	// year-scoped query down to a single unambiguous result, trust it rather than dropping the film.
	if (!match && data?.results?.length === 1) {
		match = data.results[0];
		console.info(
			`[film-suggestions] "${film.title}" (${film.release_year}) matched via single-result fallback -> "${match.title}"`
		);
	}

	return match;
};
