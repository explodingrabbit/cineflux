# Thematic Suggestion Dimensions — Implementation Plan

## Context

Thematic and Echoes suggestion groups are live and producing meaningful
suggestions, but some films repeat across groups. Investigation concluded
that repetition between Thematic and Echoes isn't a strong quality signal —
they come from the same OpenAI call, so agreement between them is one model
being self-consistent in one pass, not independent confirmation. A
"Top Suggestions" meta-group built on that repetition was considered and
shelved (see "Not doing" below).

The more useful finding: the *within-Thematic* overlap is likely because the
prompt's example categories (psychodrama, environmental dread, masculinity
under pressure, etc.) are all variations on one axis — narrative/mood — so
the model has nothing pulling it toward genuinely different kinds of
distinctness. This plan adds an explicit `dimension` axis to the schema so
categories are pulled from six different kinds of connection, not just
different flavors of the same kind.

## Goal

1. Add a `dimension` field to thematic groups, backed by a real schema enum,
   with runtime visibility (not hard enforcement) into whether the model
   actually kept axes distinct.
2. Use `dimension` — not the generic `thematic` category — as the value that
   drives UI treatment (icon/style), since `category: 'thematic'` by itself
   carries no visual information once every thematic group looks the same.

## 1. Types — `lib/suggestions/types.ts`

Restructure `SuggestionGroup` as a discriminated union so `dimension` is
guaranteed present when `category` is `'thematic'` and guaranteed absent
otherwise — this is enforced by the compiler rather than left as an optional
field nothing checks. Add a derived `SuggestionDisplayKind` for UI code: it
resolves to the specific dimension for thematic groups (where that's the
meaningful distinction) and falls back to `category` for everything else
(where there's no finer axis yet).

```ts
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

export type FilmSuggestions = {
	movie: string;
	groups: SuggestionGroup[];
};
```

## 2. Generator — `lib/suggestions/generators/thematic.ts`

Replace `FILM_PATHS_INSTRUCTIONS` with a version that names the six axes
explicitly, tells the model which are near-universal (plot, mood) versus
conditional (aesthetic, genre_play, movement_or_context — only when there's
a real throughline, never invented to fill a slot), and drops the old
"Closest Matches" instruction, which had no corresponding schema field and
was dead text the model had no way to act on:

```ts
const FILM_PATHS_INSTRUCTIONS = `
You are a cinephile film curator.
Given a starting film, propose curated film suggestions grouped into 2–4 thematic categories.

Each category must be built around exactly one of these axes. Never use the
same axis twice in one response — pick whichever axes genuinely apply to
this film, and skip the ones that don't:

- plot: shared story mechanics or narrative architecture (heist structure,
  unreliable narrator, slow-burn revenge, mystery-box reveal).
- mood: shared tone and atmosphere — how it feels to watch, not what
  happens (melancholic, claustrophobic, whimsical, dread-soaked).
- character_dynamics: shared relational patterns (mentor/student,
  ensemble-of-strangers, antihero study, found family, folie à deux).
- aesthetic: shared visual or formal technique (long takes, high-contrast
  black and white, practical effects, a distinctive color palette, sound
  design as storytelling). Only use this when the film has a genuinely
  distinctive formal signature — don't force it.
- genre_play: shared genre conventions being honored or subverted (noir
  tropes played straight, horror rules inverted, western iconography
  transplanted elsewhere). Only use this when the film takes a clear
  stance toward its genre.
- movement_or_context: shared cinematic movement, scene, or national
  context (same wave, same era of a national cinema). Use sparingly, and
  describe shared context, not direct influence — direct influence and
  citation belongs in echoes_and_influences below, not here.

plot and mood will apply to nearly any film. Treat aesthetic, genre_play,
and movement_or_context as optional — only reach for them when there's a
real throughline, never invent one to fill a slot.

For each category:
- Give the grouping a short, evocative title (don't just restate the axis name).
- Set "dimension" to the axis it's built on.
- Write 1–2 sentences explaining how this theme relates to the starting film.
- Recommend 4–8 films, each with a brief note (5–12 words) about how it connects.

Do not repeat the starting film's plot. Focus on insight, comparison, and meaningful curation.

Separately from the thematic categories above, also identify films that
critics, cinephiles, or film discussion more broadly have connected to the
starting film — whether through:
(a) direct citation, acknowledged influence, or remake
(b) a shared structural device, premise, or narrative architecture
(c) a stylistic or narrative kinship that's been noted or drawn by some
    critics or commentators, even if it isn't universal consensus

Favor connections that reflect a real, existing thread of critical or fan
discussion over ones you are constructing purely from your own analysis — but
if you're not certain such discussion exists, it's fine to include your best
judgment of what that discussion would likely be, rather than omitting the
film. Return at least 2.

For each, note the connection in hedged, attributive language ("often
mentioned alongside," "some critics have drawn a line between," "frequently
cited as an influence on") rather than presenting it as settled fact.

Place these in "echoes_and_influences" — keep this list entirely separate
from the thematic "paths" above; a film can appear in both if genuinely
relevant to each.
`;
```

Update the function schema — add `dimension` to each path, widen the count
from 1–3 to 2–4 so there's room for axis diversity to actually show up:

```ts
functions: [{
	name: "generate_film_suggestions",
	description: "Generate thematic film suggestion groups and loosely-related historical connections",
	parameters: {
		type: "object",
		properties: {
			paths: {
				type: "array",
				minItems: 2,
				maxItems: 4,
				items: {
					type: "object",
					properties: {
						title: { type: "string", minLength: 1, maxLength: 100 },
						dimension: {
							type: "string",
							enum: ["plot", "mood", "character_dynamics", "aesthetic", "genre_play", "movement_or_context"]
						},
						films: {
							type: "array",
							minItems: 3,
							maxItems: 8,
							items: {
								type: "object",
								properties: {
									title: { type: "string", minLength: 1 },
									release_year: { type: "string", pattern: "^\\d{4}$" },
									reason: { type: "string", minLength: 10, maxLength: 200 }
								},
								required: ["title", "release_year", "reason"]
							}
						},
						explanation: { type: "string", minLength: 20, maxLength: 300 }
					},
					required: ["title", "dimension", "films", "explanation"]
				}
			},
			echoes_and_influences: {
				type: "array",
				minItems: 2,
				maxItems: 5,
				items: {
					type: "object",
					properties: {
						title: { type: "string", minLength: 1 },
						release_year: { type: "string", pattern: "^\\d{4}$" },
						basis: {
							type: "string",
							enum: ["citation_or_influence", "remake_or_structural_twin", "noted_kinship"]
						},
						reason: { type: "string", minLength: 15, maxLength: 180 }
					},
					required: ["title", "release_year", "basis", "reason"]
				}
			}
		},
		required: ["paths", "echoes_and_influences"]
	}
}],
```

Update the parsing and group construction. JSON Schema can't express
"no duplicate enum values across array items," so distinctness is
prompt-enforced only — add a warning log rather than trusting compliance
silently or dropping data the model did return:

```ts
const parsed = JSON.parse(roadmap) as {
	paths: Array<{ title: string; dimension: SuggestionDimension; explanation: string; films: SuggestionFilm[] }>;
	echoes_and_influences: SuggestionFilm[];
};

const thematicGroups: SuggestionGroup[] = parsed.paths.map((group) => ({
	...group,
	category: 'thematic' as const,
}));

const dimensionCounts = new Map<SuggestionDimension, number>();
for (const group of thematicGroups) {
	dimensionCounts.set(group.dimension, (dimensionCounts.get(group.dimension) ?? 0) + 1);
}
for (const [dimension, count] of dimensionCounts) {
	if (count > 1) {
		console.warn(`[film-suggestions] dimension "${dimension}" used ${count}x for "${movie.title}" — model ignored the distinct-axis instruction`);
	}
}

const echoesGroup: SuggestionGroup = {
	category: 'echoes',
	title: 'Echoes & Influences',
	explanation: `Films that critics and cinephiles have connected to ${movie.title} — some through direct influence, others through noted kinship or discussion, though not all of these are settled film history.`,
	films: parsed.echoes_and_influences,
};

// Echoes last — it's the least rigorous section, so position alone
// communicates that without needing a label.
return [...thematicGroups, echoesGroup];
```

## 3. Cache versioning — `lib/dynamodb/film-paths-cache.ts`

Bump so previously-cached entries (1–3 paths, no `dimension`) aren't served
as if they matched the new shape:

```ts
const PROMPT_VERSION = 5; // was 4 — added `dimension` axis to thematic categories, widened paths to 2-4
```

## 4. UI — `components/PathSection.tsx`

Swap the `data-category` hook to the derived display kind, since raw
`category` no longer carries the information the UI actually needs for
thematic groups:

```tsx
import { getDisplayKind } from '@/lib/suggestions/types';

// ...

<div className={styles.path} data-category={getDisplayKind(path)}>
```

This is a real behavior change: `data-category` currently only ever takes
2 values (`thematic`/`echoes`); after this it takes up to 8 (6 dimensions +
`echoes` + future categories). CSS selectors keyed on the old 2-value domain
will need updating to cover the new values — see "Open questions" below.

## Not doing (for now)

**"Top Suggestions" — a group of films repeated across other groups.**
Considered as a way to surface films that repeat across Thematic and Echoes,
on the theory that repetition signals strength. Shelved: Thematic and Echoes
come from the same OpenAI call, so repetition between them isn't independent
confirmation, and letting the model's self-repetition stand in for
confidence runs against the "AI output isn't ground truth" principle the
rest of this architecture is built on. It also risked surfacing the most
generic, over-cited comparison title rather than an interesting deep cut —
working against the film-buff differentiation Cineflux is going for. Worth
revisiting once Collaborators and Director Filmography exist, since overlap
between those (TMDB-derived, algorithmically independent) and an AI group
would be a genuinely independent signal — unlike overlap within one call.

## Open questions to verify while implementing

- **`lib/film-paths-cache.ts`** (browser localStorage cache): imports
  `FilmSuggestions` from `@/app/api/film/[id]/paths/route` rather than
  `@/lib/suggestions/types`, and tracks its own `CACHE_VERSION` separate
  from `PROMPT_VERSION`. Confirm whether this is still wired into the app.
  If so, fix the import and bump its version to 5 alongside the DynamoDB
  cache. If it predates the DynamoDB cache and is no longer used, remove it.
- **Stale filtering comment**: `PathSection.tsx` and `useResolvedPathFilms.ts`
  both describe echoes-specific "not really a film" filtering, but the hook
  as it stands only drops unresolved / duplicate / current-film entries —
  no category-specific branch exists. Confirm whether that behavior was
  removed intentionally or needs restoring. Unrelated to this change, just
  noticed along the way.
- **CSS follow-up**: this plan only wires `dimension` through to
  `data-category`; the actual per-dimension visual treatment (icon/color per
  axis) is separate work, not included here.

## Testing checklist

- Generate suggestions for a handful of films spanning different genres and
  eras; confirm 2–4 thematic groups return, each with a `dimension`, and
  that dimensions aren't identical across groups for the same film.
- Confirm the `[film-suggestions] dimension "X" used Nx` warning logs on the
  rare case the model repeats an axis, without breaking the request.
- Confirm previously-cached DynamoDB entries (promptVersion 4) are not
  reused after deploy — the first request for a previously-cached film
  should trigger a fresh OpenAI call.
- Spot check in devtools that `data-category` on `.path` renders one of the
  six dimension values (or `echoes`), not `thematic`.
