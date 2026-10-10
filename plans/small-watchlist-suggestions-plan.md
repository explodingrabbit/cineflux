# Suggestions for Small Watchlists — Implementation Plan

Written against `main` as of 2026-10-09 (HEAD `069e9e4`). File paths and patterns
below were checked against that tree. Where this plan says "mirror X", X exists
and is the reference implementation.

## Context

The returning-user landing page (`components/ReturningUserHome.tsx`, rendered at
`/` by `app/page.tsx` once `watchlist.length > 0`) is built around filtering a
watchlist. With only a few films there is nothing to filter: the six mood
toggles, genre/provider filters, search and sort all act on a list that fits on
one screen.

This plan adds a **small-list mode** to that page. When the watchlist has only a
few films it shows:

1. The list itself as a plain poster grid (no filters, no search/sort bar).
2. Below it, a **Suggested** section: a single row of up to 6 films drawn from
   what the user has already added, with a one-line reason on each card.

The design reference is **board R** in the Cineflux design canvas (round 9),
with two deliberate differences:

- **No quick "add to watchlist" button** on suggestion cards. A card is just a
  link to the film page; adding happens there, as it does everywhere else.
- **No runtime on suggestion cards** (year only). See "Not doing".

Why this shape, in brief (so the reasoning travels with the plan):

- **No AI, by design.** Suggestions come from TMDB's `/recommendations`
  endpoint. See the next section for why the existing AI suggestions aren't
  reused.
- **Up to 5 seeds, all from the watchlist.** In small-list mode that is the whole
  list. Watched state is ignored: a watched film is as valid a seed as an
  unwatched one (project rule: watched state never affects suggestions).
- **Overlap first.** A film recommended from more than one of the user's films is
  a stronger signal, so those come first and say so.
- **Fails open and quietly.** If suggestions can't be loaded, the section simply
  doesn't render. The page is complete without it.

## Why not reuse the existing film-page suggestions

The obvious idea is to reuse each seed's cached "by theme" suggestions
(`FilmPathsCache`). That doesn't work well here:

- Thematic groups are **AI-written titles and years with no TMDB ids**
  (`SuggestionFilm.id` is optional and the thematic generator never sets it). The
  ids are resolved **client-side**, one `/api/film/search` call per film, in
  `lib/hooks/useResolvedPathFilms.ts`. A seed has 2–4 groups of 4–8 films, so 5
  seeds is up to ~160 search calls.
- Excluding films already on the watchlist and ranking by overlap both need ids.
- Any seed the user never opened on its film page has no cached thematic result,
  so the landing page would trigger one OpenAI call per such seed.

TMDB's `GET /3/movie/{movie_id}/recommendations` returns ids, titles, years,
posters and vote data in **one call per seed**, no AI and no resolution step. The
trade-off is flavour: TMDB's recommendations are collaborative/popularity-shaped
rather than the thematic curation the film page does. That is acceptable for a
"here's something to get you started" row. See "Open questions" for how to judge
it.

## Decisions already made (don't re-litigate)

| Decision | Choice |
| --- | --- |
| Source | TMDB `/movie/{id}/recommendations`, page 1 only, no AI |
| Seeds | Up to 5, most recently added first (`addedAt` descending, ties by `filmId`), watched or not |
| When small-list mode applies | `watchlist.length <= SMALL_WATCHLIST_MAX_FILMS`, starting at **5** (total films, watched or not) |
| Filters in small-list mode | Hidden: mood toggles, filter chips, Clear, More filters, mobile "Set the mood" bar, filters dialog, search/sort bar. Stored filter state is **ignored, not cleared** |
| Suggestions shown | Up to **6**, one row at the 6-column breakpoint |
| Exclusions | Any film already on the watchlist (watched or not), the seed films themselves |
| Eligibility | Same as the People tab: not adult, has title and poster, has a release date not in the future, not a TV movie (genre `10770`) |
| Ranking | Number of seeds that recommend it (descending), then weighted rating (descending), then TMDB order |
| Reason line | One seed: "Because you added {title}". Two or more: a chip, "Fits {n} of your films" |
| Quick add button | **Not built** |
| Mark-watched on the list cards | Kept (the existing hover check, with the same stays-in-place behaviour) |
| Server cache | None in v1; browser cache only (30 days) |
| Loading / empty / error | Render nothing for the section |

## 1. Small-list rule — `lib/watchlist/small-list.ts` (new)

```ts
export const SMALL_WATCHLIST_MAX_FILMS = 5;
export const isSmallWatchlist = (watchlist: WatchlistEntry[]): boolean =>
	watchlist.length > 0 && watchlist.length <= SMALL_WATCHLIST_MAX_FILMS;
```

Named constant, one place, so the threshold can be retuned without touching the
UI. Unit-test the boundary (0, 1, 5, 6).

## 2. Types — `lib/suggestions/types.ts`

Add, next to `FilmPeople`:

```ts
export type RecommendedFilm = {
	id: number;
	title: string;
	release_year: string;
	poster_path: string;
	vote_average: number;
	vote_count: number;
};

export type FilmRecommendations = { filmId: number; films: RecommendedFilm[] };
```

Also add `FILM_RECOMMENDATIONS_CACHE_VERSION = 1` (browser cache), with a comment
in the style of the existing ones: bump whenever the curation rules or stored
shape change. `RecommendedFilm` is deliberately **not** a `SuggestionFilm`: it
has no `reason` (the reason depends on which seeds recommended it, which is only
known client-side after merging) and it carries the vote fields the merge step
ranks on.

## 3. TMDB access — `lib/tmdb/recommendations.ts` (new)

Add `getFilmRecommendations(filmId: number)` calling
`GET /3/movie/{movie_id}/recommendations` through `createClient()`, error
handling copied from `lib/tmdb/person.ts` (`TMDB API error: {status} - ...`).

**Typing gotcha:** in `types/tmdb.v4.d.ts` the `movie-recommendations` response is
`Record<string, never>`, i.e. untyped. Don't rely on the generated type. Declare a
small local `RawRecommendation` type with only the fields used (`id`, `title`,
`release_date`, `poster_path`, `vote_average`, `vote_count`, `genre_ids`, `adult`)
and cast `data.results as RawRecommendation[]`, the same approach `person.ts`
takes for `PersonMovieCredit`. Return `[]` when `results` is missing.

## 4. Server curation — `lib/suggestions/recommendations.ts` (new)

`curateRecommendations(raw, { seedFilmId, today })` → `RecommendedFilm[]`. Pure, no
I/O, unit-testable without mocks, like `curateFilmography`.

1. Drop: the seed film; `adult`; entries with no `title`; no `poster_path`; no
   `release_date` or one after `today` (injectable, defaulting to now); TV movies
   (`genre_ids` includes `TV_MOVIE_GENRE_ID`).
2. **Keep TMDB's order** (don't re-sort here; the merge step ranks across seeds).
3. Map to `RecommendedFilm` (`release_year` = first four characters of
   `release_date`). No cap beyond what TMDB returns (page 1, up to 20).

Reuse, don't copy: import `TV_MOVIE_GENRE_ID` from `generators/people.ts`, which
already exports it. `weightedRating` there is **not** exported; export it (a
one-word change) rather than duplicating the formula. Don't refactor
`people.ts` beyond that.

Orchestrator: add `generateFilmRecommendations(movieId)` to
`lib/suggestions/index.ts`, next to `generateFilmPeople`. It calls
`getFilmRecommendations`, then `curateRecommendations`, and returns
`FilmRecommendations`. No film-level server cache (see section 5). Log one line in
the existing family so it shows under the CloudWatch filter:
`console.info('[film-suggestions] recommendations for {id}: {kept} of {raw} kept in {ms}ms')`.

## 5. Route, fetcher, browser cache

- `app/api/film/[id]/recommendations/route.ts`: copy
  `app/api/film/[id]/people/route.ts`, swapping the orchestrator, the re-exported
  type and the error string.
- `lib/film-detail-fetchers.ts`: add `fetchFilmRecommendations` mirroring
  `fetchFilmPeople` (browser cache read, fetch, write).
- `lib/cache/browser.ts`: add `readCachedFilmRecommendations` /
  `writeCachedFilmRecommendations`, copying the people pair with prefix
  `cineflux:film-recommendations`. **Differences from the others:** store
  `{ version, fetchedAt, data }` and treat an entry older than **30 days** as a
  miss (the TMDB-terms-driven TTL used for the person cache). The existing
  browser caches have no expiry because their data is AI output keyed by prompt
  version; this one is plain TMDB data and should refresh.

No DynamoDB table in v1: it's one cheap TMDB call per seed, at most 5 per visit
with a cold browser cache and none after that. If server load ever matters,
mirror `PersonFilmographyCache`. Nothing in the design depends on it.

## 6. Merge logic — `lib/suggestions/watchlist-suggestions.ts` (new)

All pure and client-safe (no `server-only` import).

```ts
export type SeedRef = { filmId: number; title: string };
export type WatchlistSuggestion = { film: RecommendedFilm; seeds: SeedRef[] };
export const MAX_SEEDS = 5;
export const MAX_SUGGESTIONS = 6;
```

- `pickSeeds(watchlist, max = MAX_SEEDS): SeedRef[]`: sort by `addedAt`
  descending (ties by `filmId` ascending, so the result is deterministic), take
  `max`. Watched or not.
- `mergeSuggestions(perSeed: { seed: SeedRef; films: RecommendedFilm[] }[], excludeIds: Set<number>, limit = MAX_SUGGESTIONS): WatchlistSuggestion[]`:
  1. Walk seeds in order, then each seed's films in order, accumulating by film id:
     `{ film, seeds: [...], firstIndex }`, where `firstIndex` is a running counter
     of first sight. Skip any id in `excludeIds`.
  2. Sort by `seeds.length` descending, then `weightedRating(vote_average, vote_count)`
     descending, then `firstIndex` ascending. Ties are fully resolved, so the order
     is stable between renders and visits for the same inputs.
  3. Slice to `limit`.
- `suggestionReason(s: WatchlistSuggestion): { kind: 'single'; title: string } | { kind: 'multi'; count: number }`.
  Keeps the copy decision out of the component and testable.

## 7. Hook — `lib/hooks/useWatchlistSuggestions.ts` (new)

```ts
useWatchlistSuggestions(watchlist: WatchlistEntry[], enabled: boolean)
  → { seeds: SeedRef[]; suggestions: WatchlistSuggestion[]; isLoading: boolean }
```

- `seeds = useMemo(() => pickSeeds(watchlist), [watchlist])`.
- SWR key: `enabled && seeds.length > 0 ? ['watchlist-suggestions', ...seeds.map(s => s.filmId)] : null`.
  Same options as the other fetchers' SWR calls (`revalidateOnFocus: false`,
  `revalidateOnReconnect: false`).
- Fetcher: `Promise.allSettled(seeds.map(seed => fetchFilmRecommendations(['film-recommendations', String(seed.filmId)])))`.
  A rejected seed is **dropped, not fatal** (`console.warn` and continue), as in
  the People generator. If every seed fails, return `[]` rather than throwing.
- **Apply exclusions outside the fetcher**, in a `useMemo` over the live
  watchlist ids (`mergeSuggestions(perSeed, new Set(watchlist.map(e => e.filmId)))`),
  so adding or removing a film elsewhere doesn't refetch anything. Only a change
  to the seed set does, and those fetches are browser-cache hits.
- Fetches nothing while `enabled` is false. `SmallWatchlistHome` passes `true`;
  the flag exists so the hook can be mounted unconditionally.

## 8. UI

### 8a. `FilmGridCard` — `components/FilmGridCard.tsx`

Add an optional `caption?: ReactNode`, rendered under the meta line, after the
tags row. Suggestion cards pass `caption` and no `tags`, no `status`, and no
`onToggleWatched`. Leave the existing watched-toggle and stretched-link
structure exactly as it is. Add a `.caption` rule in `FilmGridCard.module.css`
(muted, 12px, matching `.meta`'s colour family). Don't pass `runtime`.

### 8b. A shared grid — `components/FilmGrid.tsx` (new, small)

`WatchlistResultsSection.module.css`'s `.grid` (6 / 4 / 2 columns at the
1024 / 640 breakpoints, 28px / 20px gap) is about to be needed in two more
places, and `FilmGridCard`'s `POSTER_SIZES` comment already says it mirrors that
grid's math. Extract it into a tiny `FilmGrid` component (`<ul>` with the grid
class, `children`), and switch `WatchlistResultsSection` to use it. This must be
behaviour-neutral; check the existing grid renders identically.

### 8c. `components/WatchlistSuggestions.tsx` (+ `.module.css`) (new)

Props: `{ seeds: SeedRef[]; suggestions: WatchlistSuggestion[] }`. Renders `null`
when `suggestions` is empty.

- A top rule (`border-top`, same ink tone as the other dividers), then:
  eyebrow **"Suggested"** (the existing small-caps label style, see
  `FilterSection`/`PageHeading` for the token), heading (`h2`) **"More like the
  films on your list"**, and a muted subtitle: one seed → `Based on {title}`;
  more → `Based on the {n} films you've added` (digits are fine).
- A `FilmGrid` of `FilmGridCard`s: `href={buildFilmPath(film.id, film.title)}`,
  `posterPath={film.poster_path}`, `title`, `year={Number(film.release_year)}`,
  and `caption`:
  - `single` → plain muted text, `Because you added {title}`.
  - `multi` → a small chip, `Fits {n} of your films`. Reuse the existing tag chip
    component/styles if it fits (the mood tags use one); otherwise a local style
    with the accent border/wash used for selected states. Optionally set the
    chip's `title` attribute to the seed titles.
- No add button, no hover affordance beyond the card's own.

### 8d. Extract the grid's watched-toggle state

`ReturningUserHome.tsx` owns `pendingWatchedIds` and `handleToggleWatched`
(stay-in-place logic). Small-list mode needs the same behaviour, so extract
`lib/hooks/useGridWatchedToggle.ts` returning
`{ pendingWatchedIds, handleToggleWatched, resetPending }` and use it in both
components. Keep the existing semantics exactly: no timer, an id is evicted only
by `resetPending` (`ReturningUserHome` calls it when mood/genre/provider filters
change) or by un-watching. Behaviour in `ReturningUserHome` must not change.

### 8e. `components/SmallWatchlistHome.tsx` (+ `.module.css`) (new)

Rendered instead of `ReturningUserHome` for small lists.

- `useSyncedWatchlist()` for `{ watchlist, markWatched, markUnwatched }` (same
  source `ReturningUserHome` uses, so the account sync works unchanged).
- Queue: `deriveFilteredWatchlistQueue(watchlist, EMPTY_MOOD_FILTER, [], pendingWatchedIds, EMPTY_PROVIDER_FILTER).queueBeforeSearch`,
  ordered as the Watchlist panel's default ("Recently added"; find the
  `QueueSortMode` key rather than guessing it). **Do not read the stored filter
  state** (`useWatchlistFilterState`), and do not clear it: if the list later
  grows past the threshold, the user's last filters should still be there.
- `PageHeading title="What to watch?"`, subtitle: `{n} unwatched film(s)`, or
  `Nothing unwatched on your list yet` when the queue is empty. (`n` here counts
  the queue including pending-watched films, matching the grid. This also avoids
  the known "47 of 46" mismatch; don't reintroduce it.)
- When the queue is non-empty: a `FilmGrid` of `FilmGridCard`s exactly as in
  `WatchlistResultsSection` (priority on the first 6, `watched`,
  `onToggleWatched`, `tags={matchedRowTags(entry, EMPTY_MOOD_FILTER, [])}`;
  whatever that returns with no filter is fine, and the mockup's mood tags on
  these cards are a mockup liberty, so don't add tags that the function doesn't
  produce).
- `WatchlistSuggestions` below, fed by `useWatchlistSuggestions(watchlist, true)`.
- No `usePopstateAwareScrollReset`, no `useScrollLock`, no dialog. There's no
  filter state to react to.
- Do not call `useWatchlistProviderRefresh`: it only runs once the filters dialog
  has been opened, and this mode has none.

### 8f. Dispatcher — `app/page.tsx`

```tsx
watchlist.length === 0
	? <NewUserHome />
	: isSmallWatchlist(watchlist) ? <SmallWatchlistHome /> : <ReturningUserHome />
```

Update the comment above it (it currently describes a two-way split).
The first-paint flash noted in that comment is unchanged and out of scope.

## Not doing (for now)

- **A quick "add to watchlist" button on suggestion cards.** Decided against for
  now; cards link to the film page. (The design canvas has it drawn on board R
  and U. Ignore those parts.)
- **Runtime on suggestion cards.** TMDB's recommendations don't include it; it
  would take a details call per film.
- **Mood tags or scores on suggestions.** Unscored, and scoring costs an OpenAI
  call each.
- **The all-watched state for large lists** (board S) and **one row per seed**
  (board T). Separate follow-ups. Note small-list mode does cover a *small* list
  whose films are all watched: it shows the empty-queue subtitle plus suggestions.
- **A "show different suggestions" control.** The order is deliberately stable.
- **AI-written suggestions or reasons.** The reason lines are templates.
- **A DynamoDB cache** for recommendations (see section 5).
- **Using availability (providers) or watched state to shape suggestions.**
  Neither affects them, by project rule.
- **Changes to the film page, the Watchlist panel, or `ReturningUserHome`'s
  behaviour** (other than the behaviour-neutral hook extraction in 8d).

## Open questions to verify while implementing

- **Is TMDB's recommendation quality good enough?** Try 3 or 4 real small
  watchlists (an arthouse pair, a mainstream pair, one obscure film). If the
  results are poor for obscure seeds, try `/movie/{id}/similar` as a fallback for
  seeds that return fewer than ~5 eligible films before changing the approach.
- **The threshold.** `SMALL_WATCHLIST_MAX_FILMS = 5` is a guess. The mood filter
  needs several *scored* films to be useful, so the right number may be higher.
  It's one constant. An unwatched-count rule is the obvious alternative, but it
  can flip the layout mid-visit as films are marked watched, which is why the
  rule here uses total films.
- **A list with one or two films** produces a very sparse grid above the
  suggestions. Check it looks intentional; if not, consider a minimum for the grid
  heading or spacing before reaching for a layout change.
- **Eligibility strictness.** No minimum vote count is applied, because the
  weighted rating already demotes thin ones. If obscure junk reaches the top six,
  add a floor (e.g. `vote_count >= 50`) as a named constant.
- **Genre ids on recommendations.** Confirm `genre_ids` is present on
  `/recommendations` results (it is on search results). If not, the TV-movie
  filter silently does nothing for them.
- **Chip component reuse.** Check whether the mood tag chip can be reused as-is
  for "Fits {n} of your films" or whether it assumes a mood.

## Testing checklist

Unit tests (vitest, colocated `*.test.ts`; follow the mocking pattern in
`lib/cache/dynamodb.test.ts` and `generators/people.test.ts`):

- `isSmallWatchlist`: 0 → false; 1 → true; `SMALL_WATCHLIST_MAX_FILMS` → true;
  one more → false.
- `curateRecommendations`: drops the seed, adult, no-title, no-poster,
  future-dated, no-date and TV-movie (`10770`) entries; keeps TMDB order; maps
  `release_year`.
- `pickSeeds`: newest five by `addedAt`; deterministic on ties; includes watched
  films; fewer than five returns them all.
- `mergeSuggestions`: a film recommended by two seeds outranks one recommended by
  one even with a lower rating; equal seed counts rank by weighted rating (a 9.0
  with a handful of votes loses to a 7.8 with thousands); ties fall back to first
  seen; excludes ids in `excludeIds` (including watched films' ids and the seeds
  themselves); respects `limit`; seed attribution lists every seed that
  recommended the film.
- `suggestionReason`: one seed → `single` with the title; two or more → `multi`
  with the count.
- Browser cache: version mismatch and an entry older than 30 days are misses;
  malformed JSON is a miss; write failures don't throw.
- `useGridWatchedToggle` (if testable with the existing hook-test setup, see
  `lib/hooks/useWatchlistPanel.test.ts`): mark adds to pending, un-watch removes
  it, `resetPending` clears.

Manual:

- Watchlist of 3: no mood toggles, chips, Clear, More filters, search/sort bar or
  mobile "Set the mood" bar; the grid shows the 3 films; a Suggested section
  follows with up to 6 cards.
- A suggestion recommended from two of the films shows the "Fits 2 of your films"
  chip and sorts first. Others say "Because you added …".
- No suggestion is a film already on the list, watched or not, and none is one of
  the seeds.
- Add a 6th film (from a film page) and return to `/`: the full page with filters
  appears, and any previously stored filters are still applied.
- Remove films down to 5: small-list mode, with the stored filters untouched.
- Set a mood filter on a larger list, then shrink to 5: the filters are hidden
  *and not applied* (the grid shows every unwatched film).
- Mark a film watched from the grid in small-list mode: it stays in place,
  dimmed, with the "Watched" pill; the subtitle count doesn't drop below the
  number of posters shown.
- Watchlist of 2, both watched: subtitle "Nothing unwatched on your list yet", no
  grid, suggestions still shown.
- Block `/api/film/*/recommendations` (offline or devtools): the page renders the
  list and no Suggested section, with no error UI. Block just one seed: the other
  seeds still produce suggestions.
- Network tab: the first visit makes one request per seed (at most 5) and the
  second visit makes none; the 30-day expiry is honoured (edit `fetchedAt` in
  localStorage to confirm a refetch).
- The `ReturningUserHome` grid and the shared `FilmGrid` extraction render
  identically to before (6 / 4 / 2 columns), and the existing mark-watched
  behaviour is unchanged after the hook extraction.
- `yarn lint`, `yarn test` and a typecheck are clean.

## Implementation notes (2026-10-09)

Deviations from the plan above, made while implementing:

- **`weightedRating`, `TV_MOVIE_GENRE_ID` and the eligibility rule moved to
  `lib/suggestions/tmdb-ranking.ts`** instead of exporting `weightedRating` from
  `generators/people.ts`. That module is `server-only`, and the client-side
  `mergeSuggestions` needs `weightedRating`. The eligibility filter is now one
  shared `isEligibleTmdbFilm`, used by both `curateFilmography` and
  `curateRecommendations`, rather than a copy.
- **`WatchlistGrid`** (watchlist entries as `FilmGridCard`s with the
  mark-watched checkbox) was extracted alongside `FilmGrid`, so
  `WatchlistResultsSection` and `SmallWatchlistHome` share the card loop.
  `WatchlistSuggestions` uses `FilmGrid` directly.
- **`FILM_GRID_PRIORITY_COUNT`** (the "first row skips lazy-loading" count)
  moved from `WatchlistResultsSection` into `FilmGrid.tsx`.
- The "Fits {n} of your films" chip reuses `Tag` (`size="sm"`, filled) as-is,
  not an accent-bordered chip: an edge would read as pressable, and it isn't.
  The seed titles are on a wrapping span's `title`.
- The browser-cache read/write take an optional `now` for testing.
