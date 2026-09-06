'use client';

import useSWR from 'swr';
import type { PathFilm, ResolvedPathFilm } from '@/components/PathFilmCard';
import { SearchFilmsResult } from '@/lib/tmdb/search';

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

const resolveFilm = async (film: PathFilm): Promise<PathFilm> => {
	if (film.id && film.poster_path) return film;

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

	return match ? {
		...film,
		id: match.id,
		poster_path: match.poster_path,
		backdrop_path: match.backdrop_path,
		// The AI may have used a foreign/original or alternate title to name the film (that's how it
		// matched); once resolved, display TMDB's own title for consistency with the rest of the UI.
		title: match.title || film.title,
		// sometimes the TMDB API returns a release_date that is different from the one in the roadmap suggestion, so we use the release_date from TMDB if available, otherwise we fall back to the release_year from the roadmap suggestion.
		release_year: match.release_date?.split('-')[0] || film.release_year
	} : film;
};

const resolveFilms = async ([, , films]: [string, string, PathFilm[]]): Promise<PathFilm[]> =>
	Promise.all(films.map(resolveFilm));

export const useResolvedPathFilms = (films: PathFilm[], currentFilmId?: number) => {
	const key = films.map(f => `${f.title}|${f.release_year}|${f.id ?? ''}`).join(',');

	const { data, isLoading } = useSWR(
		['resolved-path-films', key, films],
		resolveFilms,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000, // 1 minute
		}
	);

	const seenIds = new Set<number>();

	const resolvedFilms = (data ?? []).filter((film): film is ResolvedPathFilm => {
		// Suggestions the roadmap generated but that don't correspond to any
		// real TMDB title (or that our search couldn't match) never got an id.
		if (!film.id) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (${film.release_year}) — could not be resolved in TMDB`
			);
			return false;
		}

		if (currentFilmId != null && film.id === currentFilmId) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (id ${film.id}) — same as the film currently being viewed`
			);
			return false;
		}

		// Different roadmap suggestions (or a title our search matched
		// differently than expected) can resolve to the same TMDB id.
		if (seenIds.has(film.id)) {
			console.info(
				`[film-suggestions] filtered "${film.title}" (id ${film.id}) — duplicate of an earlier suggestion in this group`
			);
			return false;
		}
		seenIds.add(film.id);

		return true;
	});

	return { resolvedFilms, isLoading };
};
