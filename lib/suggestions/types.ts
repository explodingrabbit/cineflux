export type SuggestionCategory = 'thematic' | 'lineage';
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

export type LineageRelationship =
	| 'direct_source'
	| 'direct_influence'
	| 'cinematic_lineage'
	| 'potential_influence';

export type SuggestionFilm = {
	title: string;
	release_year: string;
	reason: string;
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
	| (BaseGroup & { category: 'lineage'; relationship: LineageRelationship });

// The value UI code should key off for icon/style choices.
export type SuggestionDisplayKind = SuggestionDimension | LineageRelationship;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	return group.category === 'thematic' ? group.dimension : group.relationship;
}

// Human-readable label for a group's display kind, used as the eyebrow
// above a suggestion group's title. For lineage groups this duplicates the
// group's own (fixed) title — the eyebrow/title split only carries distinct
// information for thematic groups, where the title is model-written.
export const DISPLAY_KIND_LABELS: Record<SuggestionDisplayKind, string> = {
	plot: 'Plot',
	mood: 'Mood',
	character_dynamics: 'Character dynamics',
	aesthetic: 'Aesthetic',
	genre_play: 'Genre play',
	movement_or_context: 'Movement & context',
	direct_source: 'Direct Source',
	direct_influence: 'Direct Influence',
	cinematic_lineage: 'Cinematic Lineage',
	potential_influence: 'Potential Influence',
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
	'direct_source',
	'direct_influence',
	'cinematic_lineage',
	'potential_influence',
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

// Same shape as FilmSuggestions, fetched separately and lazily — kept as
// its own type so a Lineage fetch failure/loading state can't be confused
// with a Thematic one.
export type FilmLineage = {
	movie: string;
	groups: SuggestionGroup[]; // always category: 'lineage' here
};

// Shared by both the localStorage cache (lib/cache/browser.ts) and
// the DynamoDB cache (lib/cache/dynamodb.ts) — they cache the same
// FilmSuggestions data, so a single version keeps them invalidating together.
// Bump whenever the prompt, JSON schema, or model changes meaningfully.
export const FILM_PATHS_CACHE_VERSION = 7; // gpt-5.4-mini, removed the echoes & influences category

// Independent of FILM_PATHS_CACHE_VERSION — Lineage is a separate OpenAI
// call, cache table, and prompt, so it gets its own version counter rather
// than sharing Thematic's invalidation lifecycle.
export const FILM_LINEAGE_CACHE_VERSION = 3; // switched to gpt-5.4 (was -mini — mini's factual recall on obscure titles wasn't reliable enough for direct_source/direct_influence), and direct_source now covers loose/unofficial remakes and no longer lets a nameable connection hedge down to cinematic_lineage
