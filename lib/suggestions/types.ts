export type SuggestionCategory = 'thematic' | 'canonical' | 'echoes';
// Future: | 'director' | 'collaborator' — just a new generator function
// (AI-based or not) that returns SuggestionGroup[], called from
// lib/suggestions/index.ts.

export type SuggestionBasis =
	| 'citation_or_influence'
	| 'remake_or_structural_twin'
	| 'noted_kinship'; // echoes-only — strict canonical never emits this
// Only ever present on films inside a 'canonical' or 'echoes' category group.

export type SuggestionFilm = {
	title: string;
	release_year: string;
	reason: string;
	basis?: SuggestionBasis;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
};

export type SuggestionGroup = {
	category: SuggestionCategory;
	title: string;
	explanation: string;
	films: SuggestionFilm[];
};

export type FilmSuggestions = {
	movie: string;
	groups: SuggestionGroup[];
};
