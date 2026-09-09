export type SuggestionCategory = 'thematic' | 'echoes';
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

export type SuggestionBasis = 'citation_or_influence' | 'remake_or_structural_twin' | 'noted_kinship';
// Only ever present on films inside an 'echoes' category group.

export type SuggestionFilm = {
	title: string;
	release_year: string;
	reason: string;
	basis?: SuggestionBasis;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
};

type BaseGroup = {
	title: string;
	explanation: string;
	films: SuggestionFilm[];
};

export type SuggestionGroup =
	| (BaseGroup & { category: 'thematic'; dimension: SuggestionDimension })
	| (BaseGroup & { category: Exclude<SuggestionCategory, 'thematic'> });

// The value UI code should key off for icon/style choices — dimension for
// thematic groups, category for everything else. `category: 'thematic'`
// itself is never meaningful for display; it only exists so TypeScript
// knows `dimension` is present.
export type SuggestionDisplayKind = SuggestionDimension | Exclude<SuggestionCategory, 'thematic'>;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	return group.category === 'thematic' ? group.dimension : group.category;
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
	echoes: 'Echoes & influences',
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
	'echoes',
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
export const FILM_PATHS_CACHE_VERSION = 6; // gpt-5.4-mini, strengthened prompt to push the fuller path/echoes range
