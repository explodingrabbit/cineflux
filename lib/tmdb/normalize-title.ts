// Normalizes a film title for loose comparison so AI-suggested titles can be matched
// against TMDB results despite differences in punctuation, quote glyphs, leading articles,
// and Unicode compatibility characters (e.g. "Alien³" vs "Alien 3").
//
// Kept dependency-free (no TMDB API client import) so it can be shared by both the
// server-side resolver (lib/tmdb/resolve.ts) and a 'use client' hook
// (lib/hooks/useResolvedPathFilms.ts) without pulling the server-only TMDB client into
// the browser bundle.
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
