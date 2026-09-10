export type SuggestionCategory = 'thematic';
// Future: | 'director' | 'collaborator' — just a new generator function
// (AI-based or not) that returns SuggestionGroup[], called from
// lib/suggestions/index.ts.

export type SuggestionDimension =
	| 'plot'
	| 'mood'
	| 'character_dynamics'
	| 'aesthetic'
	| 'genre_play'
	| 'movement_or_context';

export type SuggestionFilm = {
	title: string;
	release_year: string;
	reason: string;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
};

export type SuggestionGroup = {
	category: SuggestionCategory;
	title: string;
	explanation: string;
	films: SuggestionFilm[];
	dimension: SuggestionDimension;
};

// The value UI code should key off for icon/style choices.
export type SuggestionDisplayKind = SuggestionDimension;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	return group.dimension;
}

// Human-readable label for a group's display kind, used as the eyebrow
// above a suggestion group's title.
export const DISPLAY_KIND_LABELS: Record<SuggestionDisplayKind, string> = {
	plot: 'Plot',
	mood: 'Mood',
	character_dynamics: 'Character dynamics',
	aesthetic: 'Aesthetic',
	genre_play: 'Genre play',
	movement_or_context: 'Movement & context',
};

// Fixed display order for groups. Generators (e.g. the AI-driven thematic
// one) don't guarantee a stable ordering, so the UI sorts by this rather
// than rendering groups in whatever order they arrive.
const DISPLAY_KIND_ORDER: SuggestionDisplayKind[] = [
	'plot',
	'mood',
	'character_dynamics',
	'aesthetic',
	'genre_play',
	'movement_or_context',
];

export function sortSuggestionGroups(groups: SuggestionGroup[]): SuggestionGroup[] {
	return [...groups].sort(
		(a, b) => DISPLAY_KIND_ORDER.indexOf(getDisplayKind(a)) - DISPLAY_KIND_ORDER.indexOf(getDisplayKind(b))
	);
}

export type FilmSuggestions = {
	movie: string;
	groups: SuggestionGroup[];
};

// Shared by both the localStorage cache (lib/cache/film-paths-browser.ts) and
// the DynamoDB cache (lib/cache/film-paths-dynamodb.ts) — they cache the same
// FilmSuggestions data, so a single version keeps them invalidating together.
// Bump whenever the prompt, JSON schema, or model changes meaningfully.
export const FILM_PATHS_CACHE_VERSION = 7; // gpt-5.4-mini, removed the echoes & influences category
