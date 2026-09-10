# Film Lineage — Implementation Plan

*(Adapted 2026-09-10 against current `main` — Echoes & Influences has already
been removed in full (`9047da9`, merged in `2502897`), so §0/§5's cleanup
work below is done. This revision also corrects several file
paths/patterns the original draft guessed at before that removal landed:
the OpenAI key now comes from SSM, not `new OpenAI()`; the cache layer
lives in `lib/cache/{dynamodb,browser}.ts`, not `lib/dynamodb/film-paths-cache.ts`;
and `DISPLAY_KIND_LABELS`/`sortSuggestionGroups` now exist in
`lib/suggestions/types.ts` and need extending, not ignoring.)*

## Context

Echoes & Influences is gone. In its place: a new **Lineage** tab, alongside
the existing **Thematic Suggestions** output. Thematic groups
(`dimension`-based) are unaffected other than having already lost the
sibling Echoes output from the same call.

Lineage sorts a film's connections into four relationship types, ordered
loosely by evidential confidence:

- `direct_source` — the film derives directly from another (remake, rework).
- `direct_influence` — a specific earlier film demonstrably influenced this one.
- `cinematic_lineage` — part of a broader cinematic development (a genre
  tradition, a director's recurring toolkit) without claiming direct influence.
- `potential_influence` — later films this one plausibly influenced, where
  the connection isn't well-documented enough to call it direct.

An empty category is correct and expected when the material doesn't support
it — this must not be designed away by prompting the model to fill slots.

The data shape mirrors the existing thematic suggestions shape, resolution
reuses the same TMDB-matching path thematic uses, and generation is lazy —
no OpenAI call until the user opens the Lineage tab. That rules out the full
film-graph/`connections[]` model from the earlier design conversation for
now: this plan generates lineage fresh per film at request time, the same
way Thematic does, rather than building the persistent cross-film graph.
That graph is still the right long-term shape if Lineage gets a "browse from
any film" or backlink use case later, but it depends on a `TmdbResolutionCache`
(deferred) to resolve `film_id`s reliably, and is a bigger architectural
commitment than this tab needs on day one.

## Goal

1. ~~Remove Echoes from the Thematic generator, schema, and types.~~ **Already
   done** — see §0.
2. Add a `lineage` category alongside `thematic` in the existing
   `SuggestionGroup` union, reusing `PathSection`, `useResolvedPathFilms`,
   and `getDisplayKind` as-is rather than building parallel UI.
3. New generator, cache (both DynamoDB and browser layers), orchestrator,
   and route for Lineage, fired only when the Lineage tab is opened.
4. Build the Lineage tab itself — there is currently no tab UI at all on
   the film detail page (see §6); Thematic groups just render in a single
   list.
5. Wire cost logging through the existing `estimateCost` pattern in
   `lib/ai-cost.ts`, same as Thematic.

---

## 0. Remove Echoes — already done

Landed in `9047da9` (merged via `2502897`). Confirmed on current `main`:

- `lib/suggestions/generators/thematic.ts` has no `echoes_and_influences`
  block, schema property, or `echoesGroup` construction.
- `lib/suggestions/types.ts` has no `SuggestionBasis` or `basis` field.
- `SuggestionCategory` is currently `'thematic'` only (§1 below extends it).
- `components/PathFilmCard.tsx` and `components/PathFilmReasonPanel.tsx`
  have no `basis`/`BASIS_LABELS` references — already cleaned up.
- `FILM_PATHS_CACHE_VERSION` (in `lib/suggestions/types.ts`, not a separate
  `lib/dynamodb/film-paths-cache.ts` file — that file doesn't exist; the
  real cache modules are `lib/cache/dynamodb.ts` and `lib/cache/browser.ts`,
  both keyed off this one exported constant) is already at `7` with the
  comment "removed the echoes & influences category". No further bump
  needed for Thematic — Lineage gets its own independent version counter
  (§3), since it's a separate cache/table entirely.

Nothing to do here. Left in as a record of what's already satisfied,
since the rest of this plan builds on it.

## 1. Types — `lib/suggestions/types.ts`

Current reality differs from what this plan originally assumed: there's no
discriminated union yet. `SuggestionGroup` today is a flat type with a
*required* `dimension` field, plus `DISPLAY_KIND_LABELS`,
`DISPLAY_KIND_ORDER`, and `sortSuggestionGroups` — none of which existed
when this plan was first drafted:

```ts
export type SuggestionCategory = 'thematic';

export type SuggestionGroup = {
	category: SuggestionCategory;
	title: string;
	explanation: string;
	films: SuggestionFilm[];
	dimension: SuggestionDimension;
};

export type SuggestionDisplayKind = SuggestionDimension;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	return group.dimension;
}

export const DISPLAY_KIND_LABELS: Record<SuggestionDisplayKind, string> = { /* ... */ };
const DISPLAY_KIND_ORDER: SuggestionDisplayKind[] = [ /* ... */ ];
export function sortSuggestionGroups(groups: SuggestionGroup[]): SuggestionGroup[] { /* ... */ }
```

`PathSection.tsx` calls `DISPLAY_KIND_LABELS[getDisplayKind(path)]`
unconditionally for its eyebrow line — if Lineage groups reach it without
an entry in that record, the eyebrow renders `undefined`. Every change
below exists to keep that call, and `sortSuggestionGroups`, working for
both categories without touching `PathSection.tsx`.

Convert to a discriminated union and extend the three shared helpers:

```ts
export type SuggestionCategory = 'thematic' | 'lineage';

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

export type SuggestionDisplayKind = SuggestionDimension | LineageRelationship;

export function getDisplayKind(group: SuggestionGroup): SuggestionDisplayKind {
	return group.category === 'thematic' ? group.dimension : group.relationship;
}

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

const DISPLAY_KIND_ORDER: SuggestionDisplayKind[] = [
	'plot', 'mood', 'character_dynamics', 'aesthetic', 'genre_play', 'movement_or_context',
	'direct_source', 'direct_influence', 'cinematic_lineage', 'potential_influence',
];

// sortSuggestionGroups is unchanged — it already sorts generically off
// getDisplayKind + DISPLAY_KIND_ORDER, so it works for a mixed or
// lineage-only array with no code change, only the data additions above.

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

// Independent of FILM_PATHS_CACHE_VERSION (currently 7) — Lineage is a
// separate OpenAI call, cache table, and prompt, so it gets its own
// version counter rather than sharing Thematic's invalidation lifecycle.
export const FILM_LINEAGE_CACHE_VERSION = 1; // gpt-5.4-mini, initial lineage prompt
```

Unlike Thematic — where `title` and `explanation` are model-written per
dimension because the axis genuinely varies per film — Lineage's four
categories mean the same thing on every film. `title` and `explanation` for
lineage groups are fixed constants assigned in code (§2), not model output.
This also keeps the four group headers consistent across films.

Note the resulting redundancy: with `DISPLAY_KIND_LABELS` and a lineage
group's own fixed `title` both resolving to e.g. "Direct Source",
`PathSection`'s eyebrow and header will show the same text twice for every
Lineage card — the eyebrow/title split only earns its keep for Thematic,
where the two differ (axis vs. model-written title). Worth a look once
Lineage is live (see "Open questions").

## 2. Generator — `lib/suggestions/generators/lineage.ts`

Follow `thematic.ts`'s actual pattern — SSM-sourced API key via
`getParameter(SSM_PARAMS.OPENAI_API_KEY)`, `estimateCost` +
`console.info` for cost logging (there is no `logAiCost` helper; the
original draft invented one) — rather than the bare `new OpenAI()` /
`logAiCost` shape this plan originally sketched before the
move-secrets-to-parameter-store migration landed:

```ts
import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import { estimateCost } from '@/lib/ai-cost';
import { getParameter, SSM_PARAMS } from '@/lib/ssm';
import type { SuggestionGroup, SuggestionFilm, LineageRelationship } from '../types';

const MODEL = "gpt-5.4-mini";

const LINEAGE_INSTRUCTIONS = `
You are a film historian mapping a film's lineage — its documented and
plausible connections to other films, and nothing else. Do not mention
books, real-world events, movements, or filmmakers except as they relate to
another specific film.

Sort connections into exactly these four categories:

- direct_source: the film directly derives from another — a remake,
  reworking, or clear direct adaptation of a prior film. Not a shared genre
  or theme; an actual derivation.
- direct_influence: a specific earlier film that demonstrably influenced
  this one — something a critic, the director, or informed consensus has
  drawn a real line between, not just a film that merely resembles it.
- cinematic_lineage: earlier films that are part of the broader cinematic
  development leading to this one — a genre tradition, a director's
  recurring toolkit, a "school" the film belongs to — without claiming the
  filmmakers specifically drew on that exact film. This is where a shared
  tradition belongs; do not inflate it into a direct_influence claim.
- potential_influence: LATER films this one plausibly influenced, where the
  connection is reasonable but not well-documented enough to call it
  direct. Reason forward cautiously — only include a film here if you have
  real basis to believe the influence plausible, not merely that they share
  a genre.

An empty category is the correct output when a film genuinely has nothing
that belongs there — do not invent a connection to avoid returning an empty
array. This especially applies to direct_source (most films have none) and
potential_influence (requires real basis, not just genre similarity).

For every connection, write "reason" in hedged, attributive language
("widely considered," "critics have noted," "generally cited as") rather
than presenting it as settled fact — except direct_source, which can state
the derivation plainly since it's the most documentable category.

Do not repeat the starting film's plot. Do not include the starting film
itself. Do not include remakes or sequels of the starting film unless they
are themselves a direct_source (i.e. the starting film is the later work).
`;

function buildLineagePrompt({
	title,
	releaseYear,
	director,
	genres,
}: {
	title: string;
	releaseYear: string | undefined;
	director: string | null;
	genres: string[];
}): string {
	return `${LINEAGE_INSTRUCTIONS}

Movie: ${title} (${releaseYear})
Director: ${director}
Genres: ${genres.join(", ")}
`;
}

const LINEAGE_LABELS: Record<LineageRelationship, { title: string; explanation: (movie: string) => string }> = {
	direct_source: {
		title: 'Direct Source',
		explanation: (movie) => `Films ${movie} directly derives from — a remake, reworking, or direct adaptation.`,
	},
	direct_influence: {
		title: 'Direct Influence',
		explanation: (movie) => `Specific earlier films with a documented or widely-drawn line to ${movie}.`,
	},
	cinematic_lineage: {
		title: 'Cinematic Lineage',
		explanation: (movie) => `Films that are part of the broader tradition ${movie} belongs to, without claiming direct influence.`,
	},
	potential_influence: {
		title: 'Potential Influence',
		explanation: (movie) => `Later films ${movie} may plausibly have influenced — documented lightly, so treat these as suggestive.`,
	},
};

// Fixed order regardless of what the model returns keys in, and regardless
// of which categories are populated — the taxonomy's order is part of its
// meaning (confidence descending, source → influence → lineage → forward).
// This governs schema property order and the returned groups[] order; it's
// intentionally separate from types.ts's DISPLAY_KIND_ORDER (§1), which
// governs UI sort order for a mixed thematic+lineage array — the two
// happen to agree today but serve different call sites.
const RELATIONSHIP_ORDER: LineageRelationship[] = [
	'direct_source',
	'direct_influence',
	'cinematic_lineage',
	'potential_influence',
];

export async function generateLineageGroups(
	movie: Awaited<ReturnType<typeof getFilmData>>['film'],
	credits: Awaited<ReturnType<typeof getFilmData>>['credits']
): Promise<SuggestionGroup[]> {
	const director = credits.crew.find((c: CrewMember) => c.job === 'Director');

	const apiKey = await getParameter(SSM_PARAMS.OPENAI_API_KEY);
	const client = new OpenAI({ apiKey });

	const prompt = buildLineagePrompt({
		title: movie.title,
		releaseYear: movie.release_date?.slice(0, 4),
		director: director?.name || null,
		genres: movie.genres.map((g: { name: string }) => g.name),
	});

	const startedAt = Date.now();
	const aiRes = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: "You generate JSON film lineage data only." },
			{ role: "user", content: prompt },
		],
		// Lower than Thematic's 0.7 — lineage claims are closer to
		// factual/historical territory than Thematic's interpretive
		// groupings, and hallucinated lineage is a worse failure than a
		// boring thematic pick. No benchmark data behind this number yet —
		// see "Open questions".
		temperature: 0.5,
		functions: [{
			name: 'generate_film_lineage',
			description: "Sort a film's documented and plausible film-to-film connections into four relationship categories by confidence.",
			parameters: {
				type: 'object',
				properties: Object.fromEntries(
					RELATIONSHIP_ORDER.map((rel) => [rel, {
						type: 'array',
						minItems: 0,
						maxItems: rel === 'direct_source' ? 3 : 6,
						items: {
							type: 'object',
							properties: {
								title: { type: 'string', minLength: 1 },
								release_year: { type: 'string', pattern: '^\\d{4}$' },
								reason: { type: 'string', minLength: 10, maxLength: 200 },
							},
							required: ['title', 'release_year', 'reason'],
						},
					}])
				),
				required: RELATIONSHIP_ORDER,
			},
		}],
		function_call: { name: 'generate_film_lineage' },
	});

	const cost = estimateCost(MODEL, aiRes.usage);
	const costLabel = cost === null ? "cost unknown" : `~$${cost.toFixed(5)}`;
	console.info(
		`[film-suggestions] lineage OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms, ${costLabel}`
	);

	const call = aiRes.choices[0]?.message?.function_call;
	const parsed = JSON.parse(call?.arguments ?? '{}') as Record<LineageRelationship, SuggestionFilm[]>;

	// Always return all four groups, even empty ones — PathSection already
	// hides a group with zero resolved films, so there's no need to filter
	// here, and keeping all four keeps the fixed order simple.
	return RELATIONSHIP_ORDER.map((relationship) => ({
		category: 'lineage' as const,
		relationship,
		title: LINEAGE_LABELS[relationship].title,
		explanation: LINEAGE_LABELS[relationship].explanation(movie.title),
		films: parsed[relationship] ?? [],
	}));
}
```

## 3. Cache — extend `lib/cache/dynamodb.ts` and `lib/cache/browser.ts`

The original draft assumed a `lib/dynamodb/film-paths-cache.ts` file that
never existed on this codebase; the real split is `lib/dynamodb/client.ts`
(bare `ddb`/`tableName` helpers, shared) and `lib/cache/{dynamodb,browser}.ts`
(the actual get/put functions, currently Thematic-only). Thematic also
caches on both ends — DynamoDB server-side and `localStorage` client-side,
via `lib/film-detail-fetchers.ts` — so Lineage needs the same two layers,
not just the DynamoDB one this plan originally scoped.

**`lib/cache/dynamodb.ts`** — add alongside the existing Thematic functions,
same file:

```ts
import { FILM_LINEAGE_CACHE_VERSION, type FilmLineage } from "@/lib/suggestions/types";

const LINEAGE_TABLE = tableName("FilmLineageCache");

export async function getCachedFilmLineage(filmId: string): Promise<FilmLineage | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({ TableName: LINEAGE_TABLE, Key: { filmId } }));
		if (!Item || Item.promptVersion !== FILM_LINEAGE_CACHE_VERSION) return null;
		return Item.lineage as FilmLineage;
	} catch (error) {
		console.warn("getCachedFilmLineage failed, falling back to a cache miss", error);
		return null;
	}
}

export async function putCachedFilmLineage(filmId: string, data: FilmLineage): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: LINEAGE_TABLE,
			Item: {
				filmId,
				promptVersion: FILM_LINEAGE_CACHE_VERSION,
				model: "gpt-5.4-mini",
				generatedAt: new Date().toISOString(),
				lineage: data,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmLineage failed, skipping cache write", error);
	}
}
```

**`lib/cache/browser.ts`** — add the localStorage mirror, same pattern as
`readCachedFilmPaths`/`writeCachedFilmPaths`:

```ts
import { FILM_LINEAGE_CACHE_VERSION, type FilmLineage } from '@/lib/suggestions/types';

const LINEAGE_KEY_PREFIX = 'cineflux:film-lineage';

type CachedLineageEntry = { version: number; data: FilmLineage };

export function readCachedFilmLineage(filmId: string): FilmLineage | null {
	try {
		const raw = window.localStorage.getItem(`${LINEAGE_KEY_PREFIX}:${filmId}`);
		if (!raw) return null;
		const parsed: CachedLineageEntry = JSON.parse(raw);
		if (parsed.version !== FILM_LINEAGE_CACHE_VERSION) return null;
		return parsed.data;
	} catch {
		return null;
	}
}

export function writeCachedFilmLineage(filmId: string, data: FilmLineage): void {
	try {
		window.localStorage.setItem(
			`${LINEAGE_KEY_PREFIX}:${filmId}`,
			JSON.stringify({ version: FILM_LINEAGE_CACHE_VERSION, data } satisfies CachedLineageEntry)
		);
	} catch {
		// quota exceeded / private mode — caching is best-effort, ignore
	}
}
```

New table needs the same `cineflux-*`-prefixed wildcard IAM policy Amplify
already grants the other `cineflux-*` tables — confirm it covers
`cineflux-FilmLineageCache` without a separate grant (it should, since the
policy is prefix-scoped, not table-enumerated).

## 4. Orchestrator + route

`lib/suggestions/lineage.ts` — mirrors `lib/suggestions/index.ts`:

```ts
import { getFilmData } from '@/lib/tmdb/film';
import { generateLineageGroups } from './generators/lineage';
import { getCachedFilmLineage, putCachedFilmLineage } from '@/lib/cache/dynamodb';
import type { FilmLineage } from './types';

export async function generateFilmLineage(movieId: string): Promise<FilmLineage> {
	const cached = await getCachedFilmLineage(movieId);
	if (cached) return cached;

	const { film: movie, credits } = await getFilmData(movieId);
	const groups = await generateLineageGroups(movie, credits);
	const result: FilmLineage = { movie: movie.title, groups };

	await putCachedFilmLineage(movieId, result);
	return result;
}
```

`app/api/film/[id]/lineage/route.ts` — identical pattern to the existing
`app/api/film/[id]/paths/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { generateFilmLineage } from '@/lib/suggestions/lineage';

export type { FilmLineage } from '@/lib/suggestions/types';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/lineage'>
) {
	const { id } = await params;

	try {
		const result = await generateFilmLineage(id);
		return NextResponse.json(result);
	} catch (error) {
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to generate film lineage' },
			{ status: 500 }
		);
	}
}
```

`lib/film-detail-fetchers.ts` — add a `fetchFilmLineage` alongside
`fetchFilmPaths`, using the browser cache from §3:

```ts
import { readCachedFilmLineage, writeCachedFilmLineage } from '@/lib/cache/browser';
import type { FilmLineage } from '@/app/api/film/[id]/lineage/route';

export const fetchFilmLineage = async ([, filmId]: [string, string]): Promise<FilmLineage> => {
	const cached = readCachedFilmLineage(filmId);
	if (cached) return cached;

	const response = await fetch(`/api/film/${filmId}/lineage`);
	if (!response.ok) {
		throw new Error('Failed to fetch film lineage');
	}
	const data: FilmLineage = await response.json();
	writeCachedFilmLineage(filmId, data);
	return data;
};
```

This route/fetcher is deliberately not called from wherever Thematic's
fetch is kicked off in `app/film/[id]/page.tsx` — see §6 for the lazy
trigger.

## 5. Resolution — no new code

`useResolvedPathFilms` operates on `PathFilm[]` (`= SuggestionFilm[]`), so
Lineage groups' films resolve against TMDB through the exact same hook,
unchanged. `PathFilmCard`/`PathFilmReasonPanel` are already clean of
`basis` (done in the Echoes removal, §0) — nothing left to do here.

## 6. UI — build the tab, then wire it lazily

**This is genuinely new work, not "wiring into an existing component."**
The original plan treated "where do the tabs live" as an open question to
confirm before writing this section; it's now confirmed there is no tab
component anywhere in this codebase (`grep` for `role="tab"`/`Tabs`/
`TabList` across the repo returns nothing) and no other place a
`Thematic`/`Lineage` split already exists. `app/film/[id]/page.tsx`
currently renders Thematic's `paths.groups` directly inside
`styles.pathsColumn` (~lines 229–249) with no tab affordance at all:

```tsx
<div className={styles.pathsColumn}>
	{pathsLoading && ( /* ... */ )}
	{!pathsLoading && pathsError && ( /* ... */ )}
	{!pathsLoading && !pathsError && paths && paths.groups && paths.groups.length > 0 && (
		<div className={styles.pathsContainer}>
			{sortSuggestionGroups(paths.groups).map((group, index) => (
				<PathSection key={index} path={group} currentFilmId={currentFilmId} />
			))}
		</div>
	)}
</div>
```

So this section needs an actual (if minimal) tab implementation: local
`activeTab` state in `FilmDetailsPage`, two buttons/tabs ("Suggestions" /
"Lineage"), and the Lineage SWR fetch gated on the tab being active — not
just a fetch-gating snippet dropped into an existing tab component. A
plain `useState<'thematic' | 'lineage'>` plus two buttons is enough; no
need for a generic `Tabs` primitive given this is the only tabbed UI in
the app so far.

```tsx
const [activeTab, setActiveTab] = useState<'thematic' | 'lineage'>('thematic');

const { data: lineage, error: lineageFetchError, isLoading: lineageLoading } = useSWR<FilmLineage>(
	activeTab === 'lineage' && filmId ? ['film-lineage', filmId] : null,
	fetchFilmLineage,
	{
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
		dedupingInterval: 60000,
	}
);
```

`null` as the SWR key is what makes this lazy — SWR does not fetch when the
key is `null`, and once the user switches to Lineage the key becomes real
and the request fires. Switching away and back within the same session
should not re-fetch (SWR's default caching on an unchanged key handles
that, matching the existing `['film-paths', filmId]` / `['film-details', filmId]`
key convention already used for Thematic and film details in this file).

Render each group with the existing component, unchanged:

```tsx
{activeTab === 'lineage' && !lineageLoading && !lineageFetchError && lineage && (
	<div className={styles.pathsContainer}>
		{lineage.groups.map((group) => (
			<PathSection key={group.relationship} path={group} currentFilmId={currentFilmId} />
		))}
	</div>
)}
```

No need to run these through `sortSuggestionGroups` — `generateLineageGroups`
already returns them in `RELATIONSHIP_ORDER`, which agrees with
`DISPLAY_KIND_ORDER` (§1).

`PathSection` already returns `null` for a group with zero resolved films,
so empty categories disappear from the UI automatically — no extra
filtering needed in the route or the tab component.

Loading state: use the existing plain `LoadingIndicator` (as Thematic's
`pathsLoading` branch already does) for the first cut, not some new belt
component — there is no `SuggestionsLoadingBelt` in this codebase (checked;
the earlier draft assumed one existed). Lineage's wait happens on
tab-click, a different moment in the user's attention than Thematic's
upfront wait, and may warrant different loading treatment — worth a
deliberate look once Lineage is live, not assumed now.

## Not doing (for now)

**The persistent `film_id` connections graph** from the earlier design
conversation. Lineage generates fresh per film at request time, same as
Thematic — not a stored directed graph. Building that graph means solving
`TmdbResolutionCache` and the cross-film `Groups`/`FilmMembership`
fan-out-on-write problem first, both already deferred for reasons unrelated
to Lineage. Revisit if Lineage grows a "jump between connected films" or
backlink feature that a per-film request can't serve.

**HOMAGE and CANONICAL CONNECTION as categories.** Considered and shelved
earlier — four categories is the cleaner core model.

**Differentiated visual weight for the two lower-confidence categories.**
`cinematic_lineage` and `potential_influence` are structurally the shakiest
of the four (interpretive judgment and forward reasoning respectively), but
this plan gives all four the same card treatment via unmodified
`PathSection`. A lighter visual treatment for those two is worth doing but
is a separate, presentation-only change on top of this.

**A generic `Tabs` component.** §6 builds a plain two-state toggle local to
`FilmDetailsPage` rather than a reusable tab primitive — there's exactly
one tabbed UI in the app so far, so extracting an abstraction now would be
speculative.

## Open questions to verify while implementing

- **The eyebrow/title redundancy for Lineage cards** (§1) — `PathSection`
  will show e.g. "Direct Source" as both the eyebrow and the header title
  for every lineage card, since both come from the same fixed label.
  Harmless but visually redundant; decide during implementation whether
  `PathSection` needs a small conditional (e.g. suppress the eyebrow when
  it equals the title) or whether it's fine as-is.
- **`temperature: 0.5`** for the lineage call is a guess based on wanting
  tighter, less inventive output than Thematic's 0.7 — no benchmark data
  behind that number yet. Worth running through
  `scripts/benchmark-suggestions.ts` once a lineage adapter exists for it
  (adapter itself isn't scoped in this plan) — confirm that script still
  exists and covers Thematic before assuming the pattern transfers.
- **`potential_influence` is the riskiest category to get right** — it asks
  the model to know a film's full downstream reception. Watch its output
  quality specifically during testing; it may need a stricter prompt, a
  lower max item count, or removal if it turns out to mostly fabricate
  plausible-sounding connections.
- **IAM policy coverage** for the new `cineflux-FilmLineageCache` table —
  confirm the existing wildcard policy picks it up without a separate
  Amplify/IAM change.

## Testing checklist

- Generate lineage for a film with a real remake (e.g. a film known to
  directly source from another) and confirm `direct_source` populates
  correctly, not just `direct_influence`.
- Generate lineage for an original, non-derivative film and confirm
  `direct_source` returns empty rather than a forced entry — check the UI
  correctly hides that section.
- Confirm the Lineage tab's network request does not fire until the tab is
  clicked (check devtools network tab on initial film-page load).
- Confirm re-opening the Lineage tab after switching away doesn't re-fetch,
  and that reloading the page and reopening Lineage hits the `localStorage`
  cache (§3) rather than the network, matching Thematic's existing
  browser-cache behavior.
- Confirm cached DynamoDB entries respect `promptVersion`
  (`FILM_LINEAGE_CACHE_VERSION`) the same way Thematic's cache does —
  change the prompt, confirm a stale entry isn't served.
- Confirm `DISPLAY_KIND_LABELS` has an entry for all four
  `LineageRelationship` values — a missing one renders `undefined` in
  `PathSection`'s eyebrow rather than failing typecheck, since the record
  type only catches this if `SuggestionDisplayKind` is threaded through
  correctly.
- Switch between the Thematic and Lineage tabs a few times and confirm no
  layout jump/flash and that Thematic's already-loaded data doesn't
  disappear while Lineage loads.
