# Suggestions From Watched Films — Implementation Plan

Written against `main` as of 2026-11-08 (HEAD `bba7971`). File paths and patterns
below were checked against that tree. Where this plan says "mirror X", X exists
and is the reference implementation.

Branch: `watched-film-suggestions`. One commit per numbered step below, in order
(see "Commit order"). Commit only; don't merge.

## Context

The returning-user landing page ("What to watch?", `app/page.tsx`) has two modes,
chosen by `hasFewUnwatched` (`lib/watchlist/queue.ts`, `FEW_UNWATCHED_MAX = 5`):

- `FewFilmsHome`: a plain grid of the unwatched films plus a **Suggested** row.
- `ManyFilmsHome`: the mood bar, filters dialog and the searchable, sortable grid.
  **No Suggested row.**

So suggestions only appear when the user has five or fewer unwatched films, and
they are seeded from the most recently *added* films, watched or not, using TMDB's
`/recommendations` endpoint (`lib/hooks/useWatchlistSuggestions.ts`,
`lib/suggestions/watchlist-suggestions.ts`).

This plan changes that in three ways:

1. **The Suggested row shows in both modes**, whatever the unwatched count.
2. **Seeds come from films the user has watched first**, and suggestions are built
   from each seed's cached **thematic AI suggestions** (the film page's "by theme"
   tab), with TMDB recommendations as the fallback.
3. **In `ManyFilmsHome` the results grid is capped** with a "Load more" button, so
   the row below it stays reachable, plus a "Jump to suggestions" link in the
   heading.

Layout reference is wireframe board A (row below the grid). It's a private
artifact, so everything needed from it is restated here.

Why this shape, in brief (so the reasoning travels with the plan):

- **Watched films are the strongest taste signal the app has.** Project rule: watched
  state never *filters* suggestions, but it is fine, and now preferred, as a seed.
- **Thematic AI suggestions are the product's differentiator**, and the film page
  already generates and caches them per film. Reusing them gives the landing page
  the same flavour as the film page, at no extra cost for any film whose suggestions
  already exist.
- **Overlap first.** A film suggested for more than one seed is a stronger signal, so
  it ranks first and says so.
- **Reasons live in the hover panel.** Each card stays a plain poster, title and
  year. Why it was suggested appears in the same "Why this film" panel the film
  page's suggestions use (`PathFilmReasonPanel`), not as a caption or chip on the
  card.
- **AI calls stay bounded.** At most one cold generation per page load, and only when
  none of the seeds has a saved result. Every other seed that lacks one falls back to
  TMDB. The result of that one generation is cached, so the next load has it.
- **Wait, then show once.** While a cold generation runs the row shows its loader and
  nothing else. It appears once, in final order. Nothing reshuffles after it.
- **Fails open and quietly.** If suggestions can't be built, the section doesn't
  render. The page is complete without it.

## Decisions already made (don't re-litigate)

| Decision | Choice |
| --- | --- |
| Availability | The Suggested row shows in both homes, whatever the unwatched count |
| Layout | The row sits **below** the results grid |
| Grid in `ManyFilmsHome` | Capped at a fixed number of films, with a **Load more** button and a **Jump to suggestions** link in the heading |
| Source | Thematic AI suggestions per seed; TMDB `/recommendations` as the fallback |
| Overlap | A film in the thematic suggestions of several seeds is promoted. Repeats within one seed's groups count once |
| AI calls | No more than one cold generation per load, and only if no seed has saved suggestions |
| Waiting | The row waits for the cold generation to finish before showing anything. No time limit for now. If the call fails, that seed falls back to TMDB |
| Mood | Suggestions are not mood-filtered |
| Reason per suggestion | Shown in the "Why this film" panel (`PathFilmReasonPanel`) on hover and focus. **No chip and no caption** on the card |
| Exclusions | Any film already on the watchlist (watched or not) and the seeds themselves |
| Eligibility | Same rule as the People tab and today's row: `isEligibleTmdbFilm` (not adult, has title and poster, has a release date not in the future, not a TV movie) |
| Failure | Render nothing for the section (loader while loading) |

## Defaults chosen in this plan

Not yet confirmed by Ben. Each is a named constant or one small function, so
changing one shouldn't ripple.

| Default | Choice | Where |
| --- | --- | --- |
| Seed count and fill-in | Up to **5** seeds: the most recently *watched* films first (`watchedAt` descending), then the most recently *added* unwatched films to fill any remaining slots | `pickSeeds`, `MAX_SEEDS` |
| What counts as "saved" | A film's thematic suggestions are in the browser cache **or** the shared server cache (DynamoDB `FilmPathsCache`). The server read is cache-only and never generates | New cache-only batch route |
| Cold-call rule | Literal: one generation **only when no seed is saved**. It goes to the first seed (the most recently watched). Every other seed uses TMDB | `chooseSources` |
| Cold call after a failed cache read | If the cache-only read itself fails, **skip** the cold generation (we don't know what's saved) and use TMDB for the seeds not in the browser cache | `chooseSources` |
| Matching AI titles to TMDB ids | Rank candidates on title+year **before** resolving, then resolve only the top **12** with the existing client-side search matcher | `RESOLVE_LIMIT` |
| Ranking after resolving | Seeds that suggest it (descending), then weighted rating using the vote data from the search result that resolved it, then first seen. This is today's `mergeSuggestions`, unchanged | `mergeSuggestions` |
| TMDB fallback size | The first **6** eligible recommendations per fallback seed, in TMDB order, so popular TMDB picks can't crowd out thematic ones | `FALLBACK_PER_SEED` |
| Reason copy (in the panel) | One watched seed: "Because you watched {title}". One unwatched seed: "Because you added {title}". Two or more seeds: "Fits {n} of your films: {titles}" | `suggestionReason` |
| Subtitle copy | One seed: "Based on {title}". All seeds watched: "Based on the {n} films you've watched". Otherwise: "Based on {n} films from your list" | `WatchlistSuggestions` |
| Grid cap | **12** films, "Load more" adds 12. The cap resets to 12 when a filter, the search text or the sort changes | `RESULTS_PAGE_SIZE` |
| Jump link | `ManyFilmsHome` only, shown whenever the Suggested section is rendered (including its loader). A button styled as a link that scrolls, not a `#hash` anchor | Heading |
| Seeds hold for the visit | Films marked watched on the page this visit are still treated as unwatched when picking seeds, so marking a film doesn't change the row under the visitor | `useWatchlistSuggestions` |

## 1. Two behaviour-neutral extractions

Each in its own commit. Neither changes behaviour on the film page, and existing
tests must pass untouched.

### 1a. The title-to-TMDB matcher

`lib/hooks/useResolvedPathFilms.ts` has a private `resolveFilm` that
calls `/api/film/search`, matches the result by normalized title (display title or
original title), and falls back to a single unambiguous result. The Suggested row
needs the same matching, and AGENTS.md says to extract rather than duplicate.

- New `lib/film-search-match.ts`:
  `findTmdbMatch(film: { title: string; release_year: string }): Promise<TmdbSearchResult | undefined>`,
  where `TmdbSearchResult` is one element of `SearchFilmsResult['results']`. Move the
  fetch, the `normalizeTitle` comparison and the single-result fallback (including its
  `console.info`) into it unchanged.
- `resolveFilm` in `useResolvedPathFilms.ts` becomes: return early if the film already
  has `id` and `poster_path`, call `findTmdbMatch`, and map the match onto the
  `PathFilm` exactly as it does today.
- `lib/tmdb/search.ts` is server-only. Keep the new module free of server-only imports
  (it only needs the `SearchFilmsResult` *type* and `fetch`).
### 1b. The reason panel's highlight state

`components/PathSection.tsx` owns the state behind `PathFilmReasonPanel`: a
`highlighted` value (`HighlightedPathFilm | null`), a hide timeout
(`HIGHLIGHT_HIDE_DELAY_MS`, 100ms, so moving between cards doesn't flicker the
panel) and its cleanup on unmount. The Suggested row needs the same, so extract it.

- New `lib/hooks/usePathFilmHighlight.ts` returning `{ highlighted, onHighlightChange }`.
  Move the state, the timeout, the constant and the unmount cleanup over unchanged.
  `onHighlightChange` keeps a stable identity (it's a `useCallback` today).
- `PathSection` calls the hook and passes the same two values on, as before.

## 2. Cache-only batch read of saved thematic suggestions

Client-side the cache checks are cheap, but the server cache is where most films'
suggestions live (shared by every user), and no endpoint reads it without
generating on a miss.

- `lib/suggestions/index.ts`: add
  `getSavedFilmSuggestions(movieIds: string[]): Promise<Record<string, FilmSuggestions>>`.
  `Promise.all` over the existing `getCachedFilmPaths`, keeping only hits. **No
  generation, no TMDB calls.** (`getCachedFilmPaths` already swallows DynamoDB errors
  as misses, so this can't throw.)
- `app/api/film/cached-paths/route.ts` (new): `GET ?ids=1,2,3`. Validate: digits
  only, de-duplicated, at most 10, otherwise `400`. Respond
  `{ films: Record<string, FilmSuggestions> }` with hits only. Mirror the error
  handling of `app/api/film/[id]/paths/route.ts` (`serverErrorResponse`). Export the
  response type from the route, as the other routes do.
- `lib/film-detail-fetchers.ts`: add
  `fetchSavedFilmPaths(filmIds: string[]): Promise<Record<string, FilmSuggestions>>`.
  It calls the route and, for each hit, calls `writeCachedFilmPaths` (same shape and
  version, so the film page then opens instantly). It **throws** when the request
  fails; the caller needs to tell "nothing saved" from "couldn't find out".
- Unit-test `getSavedFilmSuggestions` (mixed hits and misses; no generation path
  called) following the mocking pattern in `lib/cache/dynamodb.test.ts`.

## 3. Pure logic — `lib/suggestions/watchlist-suggestions.ts`

All pure and client-safe. This is where most of the unit tests go.

**Types and seeds**

```ts
export type SeedRef = { filmId: number; title: string; watched: boolean };
```

- `pickSeeds(watchlist, max = MAX_SEEDS)`: watched entries first, sorted by
  `watchedAt` descending (ties by `filmId` ascending); then unwatched entries by
  `addedAt` descending (same tie-break); take `max`. A watched entry is one with
  `watchedAt`, including `watchedOnly` entries. Set `watched` on each `SeedRef`.
- `suggestionReason(suggestion): string` now returns the sentence the reason panel
  shows. It returned a `single`/`multi` union for the card caption, and nothing else
  used that, so drop the union type. One seed: "Because you watched {title}" for a
  watched seed, "Because you added {title}" for an unwatched one. Two or more seeds:
  "Fits {n} of your films: {titles}", with the titles joined by
  `Intl.ListFormat('en-AU', { style: 'long', type: 'conjunction' })` (AU is the
  project's default region). No trailing full stop, matching the film page's
  reasons. In the tests, build the expected list text with the same formatter rather
  than hand-typing it.

**Candidates from thematic suggestions**

```ts
export const RESOLVE_LIMIT = 12;
export const FALLBACK_PER_SEED = 6;

export type ThemeCandidate = {
	title: string;
	releaseYear: string;
	seeds: SeedRef[];
};
```

- `themeCandidates(perSeed: { seed: SeedRef; groups: SuggestionGroup[] }[], exclude: { title: string; year: number | null }[], limit = RESOLVE_LIMIT): ThemeCandidate[]`
  1. For each seed, flatten its groups' films in `sortSuggestionGroups` order, then
     each group's own order. The index in that flat list is the film's **position**.
  2. Key each film by `normalizeTitle(title)|release_year`. A film that appears in
     several of one seed's groups counts **once**, at its earliest position.
  3. Skip any film matching an `exclude` entry via `isSameFilm` (below). This is a
     cheap pre-filter to save lookups; id-based exclusion after resolving is still
     the real one.
  4. Merge across seeds by key, recording which seeds suggested it and its smallest
     position.
  5. Sort by `seeds.length` descending, then smallest position ascending, then the
     first seed's index ascending. Position comes before seed order, so one seed's
     long list can't use up all the lookups. Every tie is resolved, so the order is
     stable between renders and visits.
  6. Slice to `limit`.
- `isSameFilm(a, b)`: normalized titles equal **and** (either year missing, or the
  years differ by at most 1). The AI's years are not always right, but a remake with
  the same title decades later is a different film.

**Choosing sources**

- `chooseSources(seeds: SeedRef[], savedIds: ReadonlySet<number>, savedLookup: 'ok' | 'failed'): { themeSeeds: SeedRef[]; coldSeed: SeedRef | null; fallbackSeeds: SeedRef[] }`:
  - `themeSeeds` = seeds in `savedIds`.
  - `coldSeed` = the first seed, **only if** `savedLookup === 'ok'` and `savedIds` is
    empty. Otherwise `null`. A failed lookup must never trigger a generation.
  - `fallbackSeeds` = every seed that is neither a theme seed nor the cold seed.
  - `savedIds` here means "saved in the browser cache or the server cache";
    `'failed'` means the server lookup threw while some seed wasn't in the browser
    cache. If every seed was in the browser cache, no server lookup was needed
    and it's `'ok'`.
  - If the cold generation then fails, the hook moves that seed to `fallbackSeeds`.

**Assembling the pools for the existing merge**

- `mergeSuggestions` stays as it is and keeps the signature
  `(perSeed: { seed, films: RecommendedFilm[] }[], excludeIds, limit)`. The hook
  feeds it, per seed, either that seed's resolved thematic films (in position
  order) or its fallback TMDB films (first `FALLBACK_PER_SEED`, TMDB order).
- Add `resolvedToRecommended(match: TmdbSearchResult): RecommendedFilm | null`:
  maps a search result to a `RecommendedFilm` (`release_year` is the first four
  characters of `release_date`, vote fields from the result) and returns `null`
  unless `isEligibleTmdbFilm(match, seedId, today)` passes. Pass `0` as `seedId`:
  seed exclusion happens by id later, in `mergeSuggestions`' `excludeIds`.

**Tests** (`watchlist-suggestions.test.ts`; extend the existing file)

- `pickSeeds`: watched before unwatched; watched by `watchedAt` descending; fill-in
  from `addedAt` descending; ties by `filmId`; `watchedOnly` counts as watched;
  `watched` flag set; fewer than five returns all. (Replace the existing "most
  recently added" test, which asserts the old ordering.)
- `themeCandidates`: flatten order; a film repeated across one seed's groups counts
  once; a film in two seeds has both seeds and sorts first; position beats seed
  order (two seeds, long lists, both are represented in the top 12); exclusion with
  `isSameFilm` (same title and year within 1 excluded; same title 30 years apart
  kept; missing year excluded); `limit` respected; deterministic on ties.
- `chooseSources`: some saved → no cold seed; none saved and lookup ok → first seed
  is cold and the rest fall back; none saved and lookup failed → no cold seed and
  all seeds fall back; all saved → no fallback.
- `suggestionReason`: a watched single seed, an unwatched single seed and a multi-seed
  film (every seed title listed, in seed order) produce the strings above.
- `resolvedToRecommended`: ineligible (no poster, future date, TV movie, adult) →
  `null`; eligible → mapped.

## 4. Hook — `lib/hooks/useWatchlistSuggestions.ts`

New signature:

```ts
useWatchlistSuggestions(
	watchlist: WatchlistEntry[],
	enabled: boolean,
	changeStatus: SetWatchStatus,
	watchedThisVisitIds: ReadonlySet<number>
) → { seeds, suggestions, isLoading, onStatusChange }
```

The return shape is unchanged, so the row component's props change only where
step 5 says.

**Seed source.** Extend the existing `seedSource` memo: after removing
`addedFromSuggestions`, map entries whose id is in `watchedThisVisitIds` to a copy
with `watchedAt` and `watchedOnly` removed (for seed picking only). A film the visitor
marks watched on this page then keeps its place among the seeds, so the SWR key
doesn't change, nothing refetches, and no cold generation is triggered. Un-watching
a film that was already watched before the visit does move it out of the watched
seeds; that's rare and fine. Exclusions keep using `seedSource` ids, as today.

**Fetcher.** Replace `fetchPerSeed` with `loadSuggestionPools(seeds, exclude)`,
which resolves to the `perSeed` pools `mergeSuggestions` takes. The SWR key stays
`['watchlist-suggestions', ...seedIds]` and the SWR options stay as they are.
Steps:

1. **Saved in the browser.** `readCachedFilmPaths(String(id))` for every seed.
2. **Saved on the server.** For seeds not found in step 1, call `fetchSavedFilmPaths`
   once with all their ids. On success `savedLookup = 'ok'`; if it throws,
   `console.warn` and `savedLookup = 'failed'`. Skip the call entirely when every
   seed was found in step 1.
3. **Choose.** `chooseSources(seeds, savedIds, savedLookup)`.
4. **Cold generation and fallbacks in parallel.** If there's a `coldSeed`, run
   `fetchFilmPaths(['film-paths', id])` (this writes the browser cache). Start the
   TMDB fetches for `fallbackSeeds` at the same time rather than after it: they don't
   depend on it. `fetchFilmRecommendations` per fallback seed, via
   `Promise.allSettled`; a rejected seed is dropped with a `console.warn`, as today.
   If the cold generation fails, `console.warn`, then fetch that seed's TMDB
   recommendations. **No retry within the visit.**
5. **Candidates.** `themeCandidates` over the theme seeds (the saved ones, plus the
   cold seed if it succeeded), with `exclude` built from the `seedSource` entries'
   `title` and `year`.
6. **Resolve.** `Promise.all` of `findTmdbMatch` over the candidates; map with
   `resolvedToRecommended`; drop `null`s and any failed lookup (a rejected search
   drops that candidate, not the whole row).
7. **Pools.** For each seed in seed order: theme seeds get the resolved films whose
   candidate lists that seed, in position order; fallback seeds get their first
   `FALLBACK_PER_SEED` TMDB films. A seed with no films contributes an empty pool.
   If every pool is empty the result is `[]` (the section renders nothing).

Add one `console.info` in the `[film-suggestions]` family stating how many seeds
were saved, and whether a cold generation ran and for which film. That's what makes
"at most one per load" checkable from the console.

`suggestions` stays a `useMemo` over `perSeed` and the live `seedSource` ids, as
today, so adding or removing a film elsewhere re-filters without refetching.

**Tests.** Render the hook (`renderHook`, as in `useWatchlistPanel.test.ts`) with
`fetch` stubbed per URL and `localStorage` cleared:

- All seeds saved in the browser: no `cached-paths` request, no `/paths` request.
- Some saved on the server only: one `cached-paths` request, no `/paths` request;
  the browser cache is written.
- None saved anywhere: exactly **one** `/paths` request, for the first seed; the
  other seeds hit `/recommendations`; nothing is shown until the generation
  resolves.
- None saved and `cached-paths` fails: no `/paths` request at all.
- Cold generation fails: that seed falls back to `/recommendations`; no retry.
- A resolved film already on the watchlist is excluded; a seed is never suggested.
- Marking a seed watched through the page (`watchedThisVisitIds`) doesn't change
  the SWR key.
- Every seed's fetch fails → `suggestions` is `[]`, no throw.

## 5. Row component and both homes

**`components/WatchlistSuggestions.tsx`**

- Give the `<section>` `id="suggested"` and `scroll-margin-top` (see step 7).
- Remove `SuggestionCaption`, the `caption` prop on each card and the `Tag` import.
  Each card shows only poster, title and year.
- Call `usePathFilmHighlight()` and render one `<PathFilmReasonPanel highlighted={highlighted} />`
  inside the section. It is `position: fixed`, so where it sits in the markup doesn't
  matter.
- Render each suggestion through a small `SuggestionItem` component. It needs its own
  `useId()` for the anchor name, which a `.map` can't hold; build the name as
  `PathFilmCard` does (`--pfr-${useId().replace(/:/g, '')}`). It passes `anchorName`
  and `onActiveChange` to `FilmGridCard`, and turns `onActiveChange(true)` into
  `onHighlightChange({ anchorName, reason: suggestionReason(suggestion) })` and
  `false` into `onHighlightChange(null)`.
- Subtitle per the defaults table.
- Wrap in `memo`, and make the `onStatusChange` the hook returns a stable
  `useCallback`, so toggling a filter in `ManyFilmsHome` doesn't re-render the row.
  Update the component and hook comments that describe the row as seeded from "the
  films you've added" or from the watchlist, where they're now wrong.

**`components/FilmGridCard.tsx`**

- Add `anchorName?: string` and `onActiveChange?: (active: boolean) => void`. Neither
  is specific to suggestions: any card can anchor a floating panel.
- `anchorName` is set as the `--card-anchor` custom property on the card's `style`, and
  `.card` gets `anchor-name: var(--card-anchor)`, as `PathFilmCard` does.
- `onActiveChange(true)` on mouse enter and focus, `(false)` on mouse leave and blur.
  React focus events bubble, so the card's link and its watch-status controls both
  count. Pass the handlers and style through `PosterCard`'s extra div attributes.
- Remove the `caption` prop and the `.caption` rule: nothing else uses them.

**`components/FewFilmsHome.tsx`**: pass `watchedThisVisitIds` (already destructured
there) to the hook. Nothing else changes.

**`components/ManyFilmsHome.tsx`**

- Also read `watchStatus` from `useSyncedWatchlist()` and `changeStatus`,
  `watchedThisVisitIds` from `useJustWatchedFilms`.
- Call `useWatchlistSuggestions(watchlist, true, changeStatus, watchedThisVisitIds)`.
- Render `<WatchlistSuggestions {...suggestedRow} watchStatus={watchStatus} />`
  directly after `WatchlistResultsSection`, before the fixed mobile bar and the
  dialog.

**Comments to update** (they now describe a one-mode feature): the mode comment at
the top of `app/page.tsx`, and the `FEW_UNWATCHED_MAX` comment in
`lib/watchlist/queue.ts` ("drops its filters for a plain grid plus suggestions").
The suggestions are no longer what distinguishes the few mode; the plain grid is.
Don't change `FEW_UNWATCHED_MAX` itself.

**Tests.** `ManyFilmsHome.test.tsx` stubs `fetch` to reject, so the row renders
nothing there and the existing render-count assertions should hold. Confirm that,
and add a case where suggestions resolve and the row appears below the grid.

## 6. Capped results grid and Load more

`components/WatchlistResultsSection.tsx`:

- `RESULTS_PAGE_SIZE = 12` (a named constant; it divides evenly into the grid's
  6 / 4 / 2 columns).
- Keep a `visibleCount` state, starting at `RESULTS_PAGE_SIZE`. Render
  `queue.slice(0, visibleCount)` in `WatchlistGrid`.
- **Reset** `visibleCount` to `RESULTS_PAGE_SIZE` when `deferredFilters`,
  `debouncedSearchQuery` or `sortMode` changes, using the adjust-state-during-render
  pattern from `app/page.tsx`. Do **not** reset when `queue` changes identity: marking
  a film watched, or the background tone/provider backfill, changes it, and the grid
  must not collapse under the visitor.
- Below the grid, when `queue.length > visibleCount`: a footer with the text
  "Showing {visibleCount} of {queue.length}" and a **Load more** button that adds
  `RESULTS_PAGE_SIZE`. Hidden when everything is showing.
- The footer goes **before** `UnscoredFilmsGroup`. That group (films with no tone
  score, shown under an active mood filter) is not capped.
- New component `components/LoadMoreFooter.tsx` (+ `.module.css`) with a
  content-agnostic API: `{ summary: string; actionLabel: string; onAction: () => void }`.
  The button is a real button with an edge, as pressable elements get; the summary is
  plain muted text with no border. Don't reuse `RevealMoreButton`: that is a "+ N more"
  chip, a different element.
- `FEW_UNWATCHED_MAX` is 5, so `FewFilmsHome` never exceeds the cap and doesn't change.

## 7. "Jump to suggestions" link

- `components/PageHeading.tsx`: add an optional `subtitleAside?: ReactNode`, rendered
  on the subtitle's line after the text with a small gap. Content-agnostic.
- `components/WatchlistHomeHeading.tsx`: add an optional `onJumpToSuggestions`. When
  present, pass a link-styled `<button type="button">` "Jump to suggestions" as the
  aside. Link-style means colour and underline, **no border**. Move the shared style
  rather than copying it if a link-button style already exists.
- `ManyFilmsHome` passes it only when the row is rendering: `isLoading ||
  suggestions.length > 0`. The handler scrolls `#suggested` into view
  (`behavior: 'smooth'`, or `'auto'` under `prefers-reduced-motion: reduce`).
  Use a button and `scrollIntoView`, not an `<a href="#suggested">`: a hash anchor adds
  a history entry, and Back would then undo the jump instead of leaving the page.
- The film header bar is sticky, so check `scroll-margin-top` on the section keeps its
  heading from landing under it, and set it if not.
- `FewFilmsHome` doesn't pass it (the row is already on screen).

## Commit order

1. `refactor:` extract the title matcher (step 1a). Behaviour-neutral.
2. `refactor:` extract the reason panel's highlight state (step 1b). Behaviour-neutral.
3. `feat:` cache-only batch read of saved suggestions (step 2).
4. `feat:` seed, candidate and source logic with tests (step 3).
5. `feat:` rebuild the suggestions hook on those (step 4).
6. `feat:` show the Suggested row in both homes, with reasons in the panel (step 5).
7. `feat:` cap the results grid with Load more (step 6).
8. `feat:` Jump to suggestions link (step 7).

Every commit leaves `yarn tsc --noEmit`, `yarn lint` and `yarn test` clean.

## Not doing (for now)

- **Lineage or People suggestions as a source.** Thematic only. Lineage is generated
  lazily on tab open and People groups are TMDB-derived and computed on demand.
- **A time limit on the cold generation.** Decided: none for now. A hung call keeps
  the row's loader up until the host's own request timeout ends it, and the seed then
  falls back to TMDB.
- **Generating more than one seed in the background**, or a retry after a failure.
- **Server-side title-to-id matching, or a saved title-to-id cache.** The client
  resolves at most 12 films per load; every visit repeats those searches (the old
  TMDB route was browser-cached for 30 days). If it shows up in load times, save the
  resolved ids against the seed.
- **Mood filtering, or any use of availability, to shape suggestions.**
- **A "show different suggestions" control.** The order is deliberately stable.
- **Changing the few/many threshold** or the mode-settling logic in `app/page.tsx`.
- **Capping the unscored-films group.**
- **A Jump link in the few mode.**
- **A visible reason on the card** (caption or chip). The reason is only in the panel.

## Open questions to verify while implementing

- **Mixed pools.** Theme films and TMDB fallback films are ranked together by seed
  count, then weighted rating. Check a real mixed list (some seeds saved, some not)
  and make sure popular TMDB picks aren't pushing out the thematic ones. If they are,
  lower `FALLBACK_PER_SEED` or sort thematic candidates ahead of TMDB at equal seed
  counts.
- **Is 12 lookups enough?** After exclusions, unresolved titles and ineligible films,
  the row should still reach six. If it often falls short, raise `RESOLVE_LIMIT`.
- **Search result fields.** Confirm `/api/film/search` results carry `genre_ids`,
  `vote_average` and `vote_count` in practice (the generated type says they exist),
  otherwise the TV-movie filter and the weighted rating quietly do nothing.
- **Cold-call latency.** Time a real cold generation from the landing page. The
  row shows only its loader until it finishes; if that is uncomfortably long, that is
  the point to revisit the "no time limit" decision.
- **Few watched films.** With no watched films at all, seeds are the five newest
  added, so the row is based on "films you've added". Check the copy reads sensibly
  for a mix of one or two watched seeds and the rest unwatched.
- **The reason panel is hover and focus only.** `PathFilmReasonPanel` is
  `aria-hidden`, relies on CSS anchor positioning (it isn't shown where that's
  unsupported) and has no touch equivalent, as on the film page. Here the reason is the
  only explanation a card has, so check it in the browsers the app targets. Also
  confirm anchor positioning still works with the grid card's `content-visibility: auto`;
  if the panel doesn't appear, that rule is the likely cause.
- **Seed churn.** Watching a film on a *different* page (the film page) changes the
  seeds on the next landing visit and may trigger a cold generation if none of the
  new seeds is saved. Expected, since it is at most one per load.

## Testing checklist

Unit tests are listed in steps 2 to 4. Manual:

- Five or fewer unwatched films: the plain grid, then the Suggested row (as today),
  now seeded from watched films first.
- Many unwatched films: the mood bar and grid as before, capped at 12 with
  "Showing 12 of N" and Load more; the Suggested row below the grid.
- "Jump to suggestions" appears in the heading only while the row is rendering, and
  scrolls to the row's heading clear of the sticky header. Back after jumping leaves
  the page (no extra history entry).
- Load more reveals 12 more each press and the footer disappears at the end.
  Changing a filter, the search text or the sort returns the grid to 12. Marking a
  film watched in the grid leaves the visible count alone and the film in place.
- Cards show only poster, title and year. Hovering or tabbing to a card shows the
  "Why this film" panel beside it, flipping to the left for the rightmost column. A
  suggestion from two seeds sorts first and its panel reads "Fits 2 of your films: A
  and B". A single-seed reason says "watched" for a watched seed and "added" for an
  unwatched one. Moving between cards doesn't flicker the panel.
- No suggestion is on the watchlist (watched or not), and none is a seed.
- Clear browser storage, with the server cache empty for all seeds: the Suggested
  section shows only its loader, then the row appears once; the console shows one
  cold generation, for the most recently watched seed, and the Network tab one
  `/paths` request. Reload: no `/paths` request.
- Block `/api/film/cached-paths` with the server cache cold: no `/paths` request is
  made and the row falls back to TMDB.
- Block `/api/film/*/paths` only: that seed falls back to TMDB and the row still
  renders.
- Block `/api/film/*/recommendations` and `/api/film/search`: the page renders
  without a Suggested section and without an error.
- Mark films watched from the grid or the row: the row doesn't reshuffle or reload.
- `yarn tsc --noEmit`, `yarn lint` and `yarn test` are clean. Don't run `next build`
  while the dev server is up (see AGENTS.md).
