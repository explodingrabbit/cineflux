import { searchFilms } from './search';

// Normalizes a film title for loose comparison so AI-suggested titles can be matched
// against TMDB results despite differences in punctuation, quote glyphs, leading articles,
// and Unicode compatibility characters (e.g. "Alien³" vs "Alien 3").
export function normalizeTitle(title: string): string {
	return title
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[‘’‚‛]/g, "'")
		.replace(/[“”„‟]/g, '"')
		.replace(/[.,]/g, '')
		.toLowerCase()
		.trim()
		.replace(/^(the|a|an)\s+/, '')
		.replace(/\s+/g, '');
}

export type TmdbMatch = {
	id: number;
	title: string;
	release_year: string;
};

/**
 * Server-side equivalent of useResolvedPathFilms' resolveFilm — same
 * normalized-title-then-single-result-fallback matching, but calls
 * searchFilms directly instead of round-tripping through /api/film/search.
 * Used to resolve lineage candidates to a canonical TMDB id at generation
 * time so a film named under two different titles (e.g. "Mad Max 2" vs. its
 * US release title "The Road Warrior") can be recognized as the same film
 * and deduplicated, rather than only catchable by exact string match.
 */
export async function resolveTitleToTmdb(title: string, releaseYear: string): Promise<TmdbMatch | null> {
	const data = await searchFilms({ query: title, year: releaseYear }).catch(() => null);

	const normalizedTitle = normalizeTitle(title);
	let match = data?.results?.find(
		(result) => normalizeTitle(result.title ?? '') === normalizedTitle || normalizeTitle(result.original_title ?? '') === normalizedTitle
	);

	if (!match && data?.results?.length === 1) {
		match = data.results[0];
	}

	if (!match?.id) return null;

	return {
		id: match.id,
		title: match.title || title,
		release_year: match.release_date?.split('-')[0] || releaseYear,
	};
}
