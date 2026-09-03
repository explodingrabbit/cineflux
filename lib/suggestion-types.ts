export type SuggestionCategory = 'thematic' | 'canonical';
// Future: | 'director' | 'collaborator' — no other changes needed to add these,
// just a new generator function that returns SuggestionGroup[] or SuggestionGroup | null.

export type SuggestionBasis = 'citation_or_influence' | 'remake_or_structural_twin';
// Only ever present on films inside a 'canonical' category group.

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
