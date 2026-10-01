# "By people" Suggestions Tab — Implementation Plan

Written against `main` as of 2026-10-01 (HEAD `55ede22`). File paths and patterns
below were checked against that tree. Where this plan says "mirror X", X exists
and is the reference implementation.

## Context

The film page has a **Suggestions** area with two route-based tabs, **by theme**
(`/film/[id]/theme`) and **by lineage** (`/film/[id]/lineage`), rendered by
`app/film/[id]/layout.tsx` via `SegmentedTabs`. Both are AI-backed. This plan
adds a third tab, **by people** (`/film/[id]/people`), that is **entirely
TMDB-derived with no AI**.

The tab shows one group per *key person* on the current film. Each group is
"more films by this person, in the role(s) they held on this film":

- Key roles: **director, writer, cinematographer, composer** (cast is
  deliberately excluded — see "Not doing").
- One group per **person**, not per credit. A person who holds several key
  roles (e.g. a writer-director) gets a single group covering all of them.
- Each group shows up to **6** of that person's other films, ranked by a
  vote-weighted rating, with a plain factual credit line per film
  ("Directed", "Written · Cinematography", etc.).

Why this shape, in brief (so the reasoning travels with the plan):

- **No AI, by design.** Filmography and credit lookups are factual; the project
  rule is that AI output is never treated as ground truth, and the existing
  split is AI for interpretive groups (theme, lineage) and TMDB for factual
  ones. Hallucination risk on credit lookups is the reason this tab doesn't
  use a model.
- **Per person, not per credit.** Per-credit grouping double-counts people who
  hold multiple credits on one film (the multi-role stacking problem found
  earlier in collaborator scoring). Merging by person ID removes it by
  construction.
- **Role-matched filmography.** A director's group shows films they *directed*,
  not every film they appear in or produced. Matching on the roles held on the
  seed film keeps each group meaningful.
- **Lazy.** Nothing fires until the tab's route is visited, same as lineage.

## Decisions already made (don't re-litigate)

| Decision | Choice |
| --- | --- |
| Roles | director, writer, cinematographer, composer |
| TMDB jobs per role | Director → `Director`; Writer → `Screenplay`, `Writer` (not `Story`/`Novel`: inconsistent in TMDB); Cinematographer → `Director of Photography`; Composer → `Original Music Composer` |
| Cap per role (people) | 2 |
| Cap total groups | 6 (drop lowest-priority beyond that) |
| Group priority / order | director, writer, cinematographer, composer; ties by TMDB credit order |
| Films per group | cap 6, minimum 2 to show the group |
| Ordering within a group | descending vote-weighted rating (not chronological, no re-sort in the UI) |
| Overlap across *different* people's groups | allowed (a film credited to both the director and the cinematographer appears in both) |
| Co-directors | each gets their own group |
| Eyebrow / title | eyebrow = **all** the roles the person held on this film, e.g. "Director & writer"; title = person's name. Roles also appear in `explanation` and in per-film credit lines |

## 1. Types — `lib/suggestions/types.ts`

Extend the existing discriminated union; don't build a parallel type.

```ts
export type SuggestionCategory = 'thematic' | 'lineage' | 'people';

export type PersonRole = 'director' | 'writer' | 'cinematographer' | 'composer';

export type SuggestionGroup =
	| (BaseGroup & { category: 'thematic'; dimension: SuggestionDimension })
	| (BaseGroup & { category: 'lineage'; relationship: LineageRelationship })
	| (BaseGroup & { category: 'people'; role: PersonRole; roles: PersonRole[]; personId: number });

export type SuggestionDisplayKind = SuggestionDimension | LineageRelationship | PersonRole;
```

- `role` is the person's **primary** role (director > writer > cinematographer >
  composer) and drives sorting and `data-category`. `roles` is **every** key role
  they held on this film, in priority order, and drives the eyebrow text.
- `getDisplayKind`: `people` returns `group.role`.
- Add `getEyebrowLabel(group: SuggestionGroup): string`. For `thematic`/`lineage`
  it returns `DISPLAY_KIND_LABELS[getDisplayKind(group)]` as today. For `people`
  it joins the labels of `group.roles`: first word capitalised, the rest
  lowercased, `&` before the last. For example `Director`,
  `Director & writer`, `Director, writer & composer`.
- `DISPLAY_KIND_LABELS` (typed `Record<SuggestionDisplayKind, string>`, so
  `tsc` will force the new entries): `director: 'Director'`, `writer: 'Writer'`,
  `cinematographer: 'Cinematographer'`, `composer: 'Composer'`.
- `DISPLAY_KIND_ORDER`: append `director, writer, cinematographer, composer`.
  `sortSuggestionGroups` needs no code change. `Array.prototype.sort` is stable,
  so two directors keep credit order.
- Add `FilmPeople = { movie: string; groups: SuggestionGroup[] }` (always
  `category: 'people'`), mirroring `FilmLineage`.
- Add `FILM_PEOPLE_CACHE_VERSION = 1` (browser cache) and
  `PERSON_FILMOGRAPHY_CACHE_VERSION = 1` (DynamoDB). Bump either whenever
  curation rules, constants, or the stored shape change.
- Update the stale `// Future: | 'director' | 'collaborator'` comment at the top
  of the file.

`SuggestionFilm.reason` is required, and `PathFilmReasonPanel` displays it. For
people groups it carries the **credit line**, not model prose.

## 2. TMDB access — `lib/tmdb/`

Add `getPersonMovieCredits(personId: number)` (new file `lib/tmdb/person.ts` or
alongside `getFilmCredits` in `lib/tmdb/film.ts`) calling
`GET /3/person/{person_id}/movie_credits` through `createClient()`. Same error
handling as `getFilmCredits`. The endpoint is already in `types/tmdb.v4.d.ts`.
Only `crew` is needed; each crew entry carries `id`, `title`, `release_date`,
`poster_path`, `vote_average`, `vote_count`, `genre_ids`, `adult`, `job`.

Runtime checks reuse the existing `getFilmDetails(filmId)` (its `runtime` field).

## 3. Generator — `lib/suggestions/generators/people.ts`

Keep **pure logic separate from I/O** so it can be unit-tested without mocks.

Tunable constants in one place (top of the file or a sibling
`people-config.ts`): `ROLE_JOBS`, `ROLE_PRIORITY`, `MAX_PEOPLE_PER_ROLE = 2`,
`MAX_GROUPS = 6`, `MAX_FILMS_PER_GROUP = 6`, `MIN_FILMS_PER_GROUP = 2`,
`SHORT_FILM_MAX_MINUTES = 40`, and the weighted-rating inputs below.

### 3a. `pickKeyPeople(credits.crew)` → `KeyPerson[]`

`KeyPerson = { personId, name, roles: PersonRole[] /* priority order */ }`.

1. For each role in `ROLE_PRIORITY`, collect crew entries whose `job` is in
   that role's `ROLE_JOBS`, deduped by person ID, and take the first
   `MAX_PEOPLE_PER_ROLE` in TMDB crew order.
2. Merge across roles by person ID (a writer-director is one `KeyPerson` with
   both roles).
3. Sort by primary role priority, then first-appearance order; slice to
   `MAX_GROUPS`.

### 3b. `curateFilmography(crewCredits, roles, { seedFilmId, today })` → `SuggestionFilm[]`

Input is that person's `movie_credits.crew`. Steps, in order:

1. Keep entries whose `job` maps to any of the person's roles (union).
2. Collapse by film ID. A person with two matching credits on one film yields
   one film whose credit line lists both roles, e.g. `Directed · Written`.
   Role labels: Directed, Written, Cinematography, Score; joined with ` · `, in
   role-priority order.
3. Drop: the seed film; `adult`; films with no `poster_path` (so the client's
   title-search fallback in `useResolvedPathFilms` never triggers for these);
   films with no `release_date` or a date after `today` (unreleased films exist
   in TMDB with zero votes); TV movies (`genre_ids` includes `10770`).
4. Rank by **weighted rating**, descending:
   `WR = v/(v+m) * R + m/(v+m) * C`, with `R` = `vote_average`, `v` =
   `vote_count`, `m` = min-votes weight, `C` = global mean rating. Starting
   values `m = 300`, `C = 6.4` are **unbenchmarked guesses** — keep them as named
   constants and see "Open questions". The weighting is what stops a
   handful-of-votes 9.0 outranking a well-attested 7.8, and it also keeps
   obscure shorts out of the top slots without a per-film runtime lookup.
5. Slice to `MAX_FILMS_PER_GROUP`.
6. **Runtime filter on that final slice only** (step 7 below, I/O side).

Output films: `{ title, release_year, reason: <credit line>, id, poster_path,
backdrop_path }`. Because `id` and `poster_path` are populated,
`useResolvedPathFilms` skips title resolution for these entirely.

### 3c. `generatePeopleGroups(movie, credits)` — the I/O wrapper

1. `pickKeyPeople(credits.crew)`.
2. For each person, in parallel via `Promise.allSettled`:
   - Check the person-filmography cache (section 4). On a hit, use it.
   - On a miss: `getPersonMovieCredits` → `curateFilmography` → runtime-check the
     final slice (calling `getFilmDetails` per film, **concurrency-limited**,
     around 6–8 at a time; `scripts/task-pool.ts` exists, so check whether it's
     reusable or inline a small limiter) → drop films with
     `0 < runtime < SHORT_FILM_MAX_MINUTES`. Unknown runtime (0/missing) **fails
     open** (keep the film). **Do not backfill** a replacement for a dropped
     short; a group occasionally showing 5 films is fine. Write the result to the
     cache — **including an empty/short result**, so thin filmographies don't
     refetch.
3. A rejected person is **dropped, not fatal**: log with `console.warn` and
   continue. The tab must still render the other groups.
4. Drop any group with `< MIN_FILMS_PER_GROUP` films (debut directors etc. simply
   don't get a group).
5. Build each group:
   - `category: 'people'`, `role: <primary role>`, `roles: <all roles>`, `personId`
   - `title: <person name>`
   - `explanation`: a template, no AI, e.g. `"{Name} directed and wrote {movie}.
     More of their work, highest-rated first."` Verbs: directed / wrote / shot /
     scored; join with commas and a final "and".
   - `films`: the curated list.
6. Return groups in priority order.

Cost logging: there's no OpenAI call, so no `estimateCost`. Log one
`console.info` line in the same `[film-suggestions]` family with duration and
the number of TMDB calls made, so it shows up under the existing CloudWatch
filter (`filter @message like /film-suggestions/`).

## 4. Caching

**Server (DynamoDB)** — keyed by **person**, so every film sharing a
cinematographer reuses the work. Add to `lib/cache/dynamodb.ts`, mirroring the
lineage get/put functions (same try/catch-and-warn, fail-to-miss behaviour):

- New table `cineflux-PersonFilmographyCache`: partition key `personId`
  (String), sort key `rolesKey` (String, the person's roles joined in priority
  order, e.g. `director+writer`). Item: `{ personId, rolesKey, promptVersion
  (=PERSON_FILMOGRAPHY_CACHE_VERSION), fetchedAt, films: SuggestionFilm[] }`.
- It caches the **curated, runtime-filtered result**, not raw credits, so a hit
  costs one DynamoDB read and **zero TMDB calls**. The tradeoff is that the same
  person under different role sets (director-only vs director+writer) is two
  entries. That's accepted: role sets repeat, and the alternative (raw-credits
  cache + curate on read) would re-run the per-film runtime checks on every
  request.
- Freshness: treat an entry older than **30 days** (`fetchedAt`) as a miss
  (application-side check; no DynamoDB TTL config needed). 30 days matches the
  TMDB-terms-driven TTL used elsewhere.

**Browser (localStorage)** — add `readCachedFilmPeople` / `writeCachedFilmPeople`
to `lib/cache/browser.ts`, copying the lineage pair (`cineflux:film-people`
prefix, `FILM_PEOPLE_CACHE_VERSION`).

Infra (manual, outside the code): create the table (on-demand billing) in
`ap-southeast-2` and **confirm the existing prefix-scoped `cineflux-*` IAM policy
on the Amplify SSR role covers it** without a separate grant. There is no
film-level server cache for this tab; the person-level cache is the server cache.

## 5. Orchestrator, route, fetcher

- `lib/suggestions/index.ts`: add `generateFilmPeople(movieId)` next to
  `generateFilmLineage` — `getFilmData(movieId)` then `generatePeopleGroups`,
  returning `FilmPeople`. (No film-level cache read/write here; see section 4.)
- `app/api/film/[id]/people/route.ts`: copy `app/api/film/[id]/lineage/route.ts`
  exactly, swapping the orchestrator and the error string; re-export `FilmPeople`.
- `lib/film-detail-fetchers.ts`: add `fetchFilmPeople` mirroring
  `fetchFilmLineage`, with the browser cache.

## 6. UI

**Route page** — `app/film/[id]/people/page.tsx`, a near-copy of
`app/film/[id]/lineage/page.tsx`: SWR key `['film-people', filmId]`, fetcher
`fetchFilmPeople`, same SWR options, `sortSuggestionGroups` on the result,
`loadingMessage="Finding the people behind this film..."`. Laziness comes for
free because the component only mounts when the route is visited.

**Tab wiring** — `app/film/[id]/layout.tsx`:

- `SuggestionsTab` becomes `'thematic' | 'lineage' | 'people'`.
- `activeTab` derivation gains `pathname.endsWith('/people') ? 'people' : ...`.
- The `onChange` handler currently maps `tab === 'lineage' ? 'lineage' :
  'theme'`; replace it with an explicit map from tab value to route segment
  (`thematic → theme`, `lineage → lineage`, `people → people`) rather than
  another nested ternary.
- Add `{ value: 'people', label: 'by people', activeColor:
  'var(--color-mode-people)' }` to the options.
- `lib/film-routes.ts`: widen `buildFilmPath`'s `tab` param to
  `'theme' | 'lineage' | 'people'`. Grep for other callers/consumers of that
  union (e.g. history strip, search results) so nothing narrows it again.
- `app/globals.css`: add `--color-mode-people` beside `--color-mode-theme`
  (hue 210) and `--color-mode-lineage` (hue 285). Pick a clearly distinct hue and
  lightness/chroma in the same range as those two; if the file defines dark-mode
  overrides for the existing mode tokens, add this one there too.

**`PathSection`** needs one small change: replace
`DISPLAY_KIND_LABELS[getDisplayKind(path)]` with `getEyebrowLabel(path)` (section
1), so the eyebrow shows every role the person held on this film over `path.title`
(person name). Theme and lineage groups get the same string as before. The
existing "hide eyebrow if it equals the title" guard is irrelevant here. It only
re-sorts by year for `category === 'lineage'`, so people groups keep their
rating order. `PathFilmCard` /
`PathFilmReasonPanel` display `film.reason` as-is (the credit line).

**Empty state** — one small addition to `components/PathsTabPanel.tsx`: an
optional `emptyMessage` prop, rendered only when `groups` is an **empty array**
(not `undefined`, which means "not loaded yet"). The people page passes something
like "No other work from this film's key people to show yet." Without it, a film
whose people have thin filmographies renders a blank tab. (`PathSection` returning
`null` for individually empty groups is unaffected.)

## Not doing (for now)

- **Cast / lead actor groups.** Weakest signal, huge filmographies, and "more
  films with X" is what every other app already does.
- **Person photos in group headers.** TMDB supplies `profile_path` on the seed
  film's crew entries, so it's a cheap follow-up (add the field to the group
  type, bump `FILM_PEOPLE_CACHE_VERSION`), but it's a presentation change on top
  of this logic.
- **"See all films by {name}" link / a person page.** Not built; revisit if a
  person page happens.
- **A "reunions" group** (films where two or more of this film's key people
  worked together again). A strong signal, noted for later; separate design.
- **`Story` / `Novel` writing credits.**
- **Caching runtimes separately.** Runtime checks are re-run only on a person-cache
  miss, and only for ≤6 films per person.
- **AI-written copy anywhere in this tab.** Explanations and credit lines are
  templates.
- **Any change to the theme or lineage tabs.**

## Open questions to verify while implementing

- **Weighted-rating constants** (`m = 300`, `C = 6.4`) are starting guesses with no
  data behind them. Sanity-check against a few real filmographies (a prolific
  director, a composer with many obscure credits) and adjust; keep them as named
  constants.
- **Existing details cache.** The project notes mention a `cineflux-FilmDetailsCache`
  (30-day TTL) for film details, but nothing in `lib/` or `app/` reads or writes
  one at the time of this plan. Runtime lookups therefore call `getFilmDetails`
  directly. If a details cache turns up on another branch, reuse it for the
  runtime lookups.
- **Concurrency limiter.** Confirm whether `scripts/task-pool.ts` can be reused
  from `lib/` (it sits under `scripts/` and may assume a Node-script context) or
  whether a few lines inline are simpler.
- **`SHORT_FILM_MAX_MINUTES = 40`** follows the usual short-film convention; it's a
  constant if it needs to move.
- **TV-movie genre ID** `10770` ("TV Movie") is TMDB's current ID — confirm against
  the genre list rather than trusting this plan.
- **Eyebrow length.** A person holding all four roles produces "Director, writer,
  cinematographer & composer". That's rare and probably fine, but check it doesn't
  wrap badly in `.pathEyebrow`.

## Testing checklist

Unit tests (vitest, colocated `*.test.ts`; follow the mocking pattern in
`lib/cache/dynamodb.test.ts`):

- `pickKeyPeople`: a writer-director collapses to one person with two roles;
  per-role cap of 2; total cap of 6 drops the lowest-priority people; co-directors
  produce two people; duplicate crew entries for one person are deduped.
- `curateFilmography`: excludes the seed film, unreleased, no-poster, adult and
  TV-movie (`10770`) entries; a 9.0 film with a handful of votes ranks below a
  7.8 film with thousands; caps at 6; returns the credit line `Directed · Written`
  for a film where the person held both roles.
- Runtime filter: drops `0 < runtime < 40`, keeps `runtime` of 0/missing, does not
  backfill.
- Person cache: version mismatch and `fetchedAt` older than 30 days are misses;
  a stored empty result is a hit; get/put failures fall back to a miss and never
  throw.
- `getEyebrowLabel`: one role → `Director`; two → `Director & writer`; three →
  `Director, writer & composer`; thematic and lineage groups unchanged.
- `generatePeopleGroups`: one person's TMDB failure drops only that group; groups
  with fewer than 2 films are dropped; groups come back in role-priority order.

Manual:

- A writer-director's film (e.g. *THX 1138*): one group for that person, not one
  per credit.
- A film with co-directors: two separate director groups.
- A debut director's film: no director group, and the tab still renders the
  others (or the empty state if none).
- Network tab on first film-page load: **no** `/people` request until the tab is
  clicked; switching away and back doesn't refetch; a reload hits the
  localStorage cache.
- Open a second film sharing a cinematographer: the person-cache hit means no
  `movie_credits` call for them (check the `[film-suggestions]` log line).
- `DISPLAY_KIND_LABELS` has entries for all four roles (`tsc` should catch a
  missing one); `getEyebrowLabel` returns the same strings as before for theme and
  lineage groups; `yarn lint`, `yarn test` and a typecheck are clean.
