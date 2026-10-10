export type SuggestionCategory = 'thematic' | 'lineage' | 'people';
// Future: a "reunions" category — films where two or more of this film's
// key people worked together again. Noted in plans/people-tab-plan.md as a
// separate design; not built.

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

// Cast is deliberately excluded (see plans/people-tab-plan.md's "Not
// doing") — weakest signal, huge filmographies, and "more films with X" is
// what every other app already does.
export type PersonRole = 'director' | 'writer' | 'cinematographer' | 'composer';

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
	| (BaseGroup & { category: 'lineage'; relationship: LineageRelationship })
	// `role` is this person's primary role (director > writer >
	// cinematographer > composer) — drives sorting and data-category.
	// `roles` is every key role they held on this film, in priority order —
	// drives the eyebrow text (see getEyebrowLabel) since a writer-director
	// gets one group, not two.
	| (BaseGroup & { category: 'people'; role: PersonRole; roles: PersonRole[]; personId: number });

// The value UI code should key off for icon/style choices.
export type SuggestionDisplayKind = SuggestionDimension | LineageRelationship | PersonRole;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	if (group.category === 'thematic') return group.dimension;
	if (group.category === 'lineage') return group.relationship;
	return group.role;
}

// Human-readable label for a group's display kind, used as the eyebrow
// above a suggestion group's title. Fixed per enum value for every
// category — the title itself is model-written per film for both Thematic
// and Lineage (and is the person's name for People), so the eyebrow is the
// one constant anchor a reader can rely on to mean the same thing across
// every film.
export const DISPLAY_KIND_LABELS: Record<SuggestionDisplayKind, string> = {
	plot: 'Plot',
	mood: 'Mood',
	character_dynamics: 'Character dynamics',
	aesthetic: 'Aesthetic',
	genre_play: 'Genre play',
	movement_or_context: 'Movement & context',
	direct_source: 'Based on',
	direct_influence: 'Inspired by',
	cinematic_lineage: 'In the tradition of',
	potential_influence: 'May have influenced',
	director: 'Director',
	writer: 'Writer',
	cinematographer: 'Cinematographer',
	composer: 'Composer',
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
	'potential_influence',
	'direct_source',
	'direct_influence',
	'cinematic_lineage',
	'director',
	'writer',
	'cinematographer',
	'composer',
];

export function sortSuggestionGroups(groups: SuggestionGroup[]): SuggestionGroup[] {
	return [...groups].sort(
		(a, b) => DISPLAY_KIND_ORDER.indexOf(getDisplayKind(a)) - DISPLAY_KIND_ORDER.indexOf(getDisplayKind(b))
	);
}

// The eyebrow text above a group's title. Thematic/lineage groups show a
// single fixed label, same as DISPLAY_KIND_LABELS always has. A people
// group instead joins every role the person held on this film — e.g.
// "Director", "Director & writer", "Director, writer & composer" — since a
// writer-director's single group needs to say so, not just show their
// primary role. Only the first label keeps DISPLAY_KIND_LABELS' own
// capitalization; the rest read as a continuation of the same phrase.
export function getEyebrowLabel(group: SuggestionGroup): string {
	if (group.category !== 'people') return DISPLAY_KIND_LABELS[getDisplayKind(group)];

	const [first, ...rest] = group.roles.map(role => DISPLAY_KIND_LABELS[role]);
	if (rest.length === 0) return first;

	const items = [first, ...rest.map(label => label.toLowerCase())];
	return items.length === 2
		? items.join(' & ')
		: `${items.slice(0, -1).join(', ')} & ${items[items.length - 1]}`;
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

// Same pattern as FilmLineage above, for the People tab.
export type FilmPeople = {
	movie: string;
	groups: SuggestionGroup[]; // always category: 'people' here
};

// Shared by both the localStorage cache (lib/cache/browser.ts) and
// the DynamoDB cache (lib/cache/dynamodb.ts) — they cache the same
// FilmSuggestions data, so a single version keeps them invalidating together.
// Bump whenever the prompt, JSON schema, or model changes meaningfully.
export const FILM_PATHS_CACHE_VERSION = 7; // gpt-5.4-mini, removed the echoes & influences category

// Independent of FILM_PATHS_CACHE_VERSION — Lineage is a separate OpenAI
// call, cache table, and prompt, so it gets its own version counter rather
// than sharing Thematic's invalidation lifecycle.
export const FILM_LINEAGE_CACHE_VERSION = 8; // title and explanation are now model-written per film per category (previously fixed templates) — eyebrow labels stay fixed via DISPLAY_KIND_LABELS

// Browser-side cache for the People tab (lib/cache/browser.ts) — bump
// whenever the curation rules, constants, or stored shape change. There is
// no OpenAI prompt behind this one (see plans/people-tab-plan.md), so this
// versions the TMDB-derived curation logic instead.
export const FILM_PEOPLE_CACHE_VERSION = 1;

// Server-side (DynamoDB) cache for a single person's curated filmography —
// keyed by personId + role set, not by film, since the same person's
// filmography is reused across every film that credits them (see
// lib/cache/dynamodb.ts). Bump for the same reasons as
// FILM_PEOPLE_CACHE_VERSION; the two are independent since one caches a
// whole film's groups and the other caches one person's curated films.
export const PERSON_FILMOGRAPHY_CACHE_VERSION = 1;

// One TMDB /recommendations result, curated (see
// lib/suggestions/recommendations.ts) — deliberately not a SuggestionFilm:
// there's no `reason` yet (that depends on which of the user's films
// recommended it, only known client-side once every seed's list is merged —
// see lib/suggestions/watchlist-suggestions.ts), and the vote fields are
// what that merge step ranks on.
export type RecommendedFilm = {
	id: number;
	title: string;
	release_year: string;
	poster_path: string;
	vote_average: number;
	vote_count: number;
};

export type FilmRecommendations = { filmId: number; films: RecommendedFilm[] };

// Browser-side cache for a film's TMDB recommendations (lib/cache/browser.ts)
// — bump whenever the curation rules or stored shape change. Like
// FILM_PEOPLE_CACHE_VERSION, there's no prompt behind this one; unlike it,
// entries also expire after 30 days, since this is plain TMDB data.
export const FILM_RECOMMENDATIONS_CACHE_VERSION = 1;
