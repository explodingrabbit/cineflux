export type SuggestionCategory = 'thematic' | 'lineage' | 'people';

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

// Cast is deliberately excluded — weakest signal, huge filmographies, and
// "more films with X" is what every other app already does.
export type PersonRole = 'director' | 'writer' | 'cinematographer' | 'composer';

export type SuggestionFilm = {
	title: string;
	release_year: string;
	reason: string;
	id?: number;
	poster_path?: string | null;
	backdrop_path?: string | null;
};

// A film in a person's cached filmography. The genre ids are what each
// viewed film ranks the pool against; they're stripped before the film
// reaches a group.
export type PersonPoolFilm = SuggestionFilm & { genre_ids: number[] };

// A film in a cached TMDB collection. The full release date is kept so films
// from the same year still sort in release order.
export type CollectionFilm = {
	id: number;
	title: string;
	// Absent when TMDB has no date for it.
	release_date: string | null;
	poster_path: string | null;
};

export type FilmCollection = {
	name: string;
	films: CollectionFilm[];
};

export type SeriesFilm = {
	id: number;
	title: string;
	// Empty when TMDB has no date for it.
	release_year: string;
	poster_path: string | null;
};

// The other films in the viewed film's TMDB collection, in release order.
export type FilmSeries = {
	name: string;
	films: SeriesFilm[];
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

// What the Lineage tab receives. The series is TMDB data with its own TTL,
// so it never goes into the AI lineage cache; absent when the film has no
// series or the lookup failed.
export type FilmLineageResponse = FilmLineage & { series?: FilmSeries };

export type FilmPeople = {
	movie: string;
	groups: SuggestionGroup[]; // always category: 'people' here
};

// Shared by both the localStorage cache and the DynamoDB cache — they cache
// the same FilmSuggestions data, so a single version keeps them invalidating
// together. Bump whenever the prompt, JSON schema, or model changes
// meaningfully.
export const FILM_PATHS_CACHE_VERSION = 10;

// Independent of FILM_PATHS_CACHE_VERSION — Lineage is a separate OpenAI
// call, cache table, and prompt, so it gets its own version counter rather
// than sharing Thematic's invalidation lifecycle.
export const FILM_LINEAGE_CACHE_VERSION = 11;

// Browser-side cache for the People tab — bump whenever the curation rules,
// constants, or stored shape change. There is no OpenAI prompt behind this
// one, so this versions the TMDB-derived curation logic instead.
export const FILM_PEOPLE_CACHE_VERSION = 3;

// Server-side (DynamoDB) cache for a single person's filmography pool —
// keyed by personId + role set, not by film, since the same pool is reused
// across every film that credits them. Bump for the same reasons as
// FILM_PEOPLE_CACHE_VERSION; the two are independent since one caches a
// whole film's groups and the other caches one person's pool.
export const PERSON_FILMOGRAPHY_CACHE_VERSION = 3;

// One curated TMDB /recommendations result — deliberately not a
// SuggestionFilm: there's no `reason` yet (that depends on which of the
// user's films recommended it, only known client-side once every seed's
// list is merged), and the vote fields are what that merge step ranks on.
export type RecommendedFilm = {
	id: number;
	title: string;
	release_year: string;
	poster_path: string;
	vote_average: number;
	vote_count: number;
};

export type FilmRecommendations = { filmId: number; films: RecommendedFilm[] };

// Browser-side cache for a film's TMDB recommendations — bump whenever the
// curation rules or stored shape change. Like
// FILM_PEOPLE_CACHE_VERSION, there's no prompt behind this one; unlike it,
// entries also expire after 30 days, since this is plain TMDB data.
export const FILM_RECOMMENDATIONS_CACHE_VERSION = 1;

// Stored shape of the landing page's saved daily Suggested row. Bump when that
// shape changes; the row is only kept for a day, so a bump costs one recompute.
export const WATCHLIST_SUGGESTIONS_CACHE_VERSION = 1;
