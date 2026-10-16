# Watchlist Performance — Implementation Plan

## Context

On the "What to watch?" landing page, a large watchlist is slow to display, and
changing a filter (mood, genre or watch provider) is slow to update the grid.

The data work is not the cause. A Node benchmark of the filter derivation
(`deriveFilteredWatchlistQueue`, `deriveSearchedSortedQueue`, the genre and
provider counts, the per-card tag lookups) on synthetic lists took ~0.4–1ms at
1,000 films and ~1–3ms at 3,000, with 6 mood axes, genres and providers
populated. Whatever makes filtering feel slow is therefore in React
rendering and the DOM, not in the sort or filter functions.

Reading the render path turned up four contributors:

1. **The whole list renders at once.** The results grid renders every film in
   the filtered queue with no paging or windowing. Each card is a poster
   `<Image>`, a link, a status-controls span with two icon buttons, and tag
   chips. Filtering also re-ranks the queue by match strength, so on every
   change React reorders existing cards rather than only adding or removing
   some.
2. **Every filter change renders the page twice.** An effect in the landing
   page calls `resetPending()` whenever a filter changes, and `resetPending`
   always sets a brand-new empty `Set`. Even when nothing was pending, React
   sees a new identity, re-renders, and the derivation `useMemo` (which depends
   on that set) re-runs and hands the grid a new queue array. The same happens
   once on mount.
3. **Nothing in the grid is memoised, and its props are never stable.**
   `onStatusChange` closures and each card's `tags` array are rebuilt on every
   render. Any re-render of the landing page — including ones unrelated to the
   grid, such as opening or closing the filters dialog, or the background
   provider refresh updating state — re-renders every card.
4. **The filters dialog is always mounted.** A native `<dialog>` that isn't
   open is still in the DOM, so the mood, genre and provider panels (including
   every genre chip and provider logo) re-render on each filter change even
   while nobody can see them.

This plan addresses those in order of payoff against effort, measuring between
steps, and treats bounding the number of rendered cards as a conditional last
step rather than a default. The cheap fixes may already be enough, and bounding
the list has real UX costs (below).

These causes come from reading the code and the benchmark, not from a browser
profile. Step 0 is to confirm them before changing anything.

## Goal

1. A filter change on a large watchlist updates the grid without a visible
   stall. Target: click to updated grid under ~100ms at the user's real list
   size (INP's "good" threshold is 200ms; leave headroom).
2. Unrelated re-renders of the landing page (opening the dialog, provider
   refresh) don't re-render the grid.
3. No change to behaviour, ordering, copy or layout.

## Branching

Per `AGENTS.md`: one branch for this plan (`watchlist-performance`), one commit
per step, behaviour-neutral extractions in their own commits. Commit only; don't
merge.

## 0. Baseline measurement (no code change)

- Use a list large enough to hurt. If the real list is small, duplicate its
  entries in the watchlist's localStorage key with new, unique `filmId`s (reuse
  the real `posterPath`s). Note that this understates image cost, since
  duplicated posters hit the browser cache.
- In the browser Performance panel, record: (a) page load to grid visible,
  (b) one mood-pill click, (c) one genre change from the dialog, (d) typing in
  the search box, (e) opening and closing the dialog. Note the INP-style
  click-to-paint time for each.
- In React DevTools Profiler, record the same filter click and check how many
  times `WatchlistHome` commits per click (expect 2 — contributor 2) and which
  components re-render.
- The dev server runs React Strict Mode, which doubles render work, and
  `AGENTS.md` forbids `next build` while it's running. So compare numbers
  relative to each other on the same setup, or measure against a deployed
  build. Don't compare dev numbers to production ones.

Write the baseline numbers in the PR description so each step can be judged
against them. If the double render or the always-mounted dialog don't show up
in the profile, say so and revisit the plan before going on.

## 1. Stop the double render

In `useGridWatchStatus`, make `resetPending` return the existing set when it's
already empty, so React bails out:

```ts
const resetPending = useCallback(
	() => setPendingWatchedIds(prev => (prev.size === 0 ? prev : new Set())),
	[]
);
```

Add a one-line comment saying why: returning the same set when it's already
empty lets React skip the re-render, and a "tidier" `new Set()` would bring the
double render back.

Behaviour is identical: the reset only has an effect when something is pending.

Test: extend the existing `useGridWatchStatus` tests with a render-count check
that calling `resetPending()` with nothing pending doesn't re-render, and that
it still clears a pending id when there is one.

## 2. Extract the grid item (behaviour-neutral commit)

Move the per-entry JSX in `WatchlistGrid` into a `WatchlistGridItem` component
in the same file: props `entry`, `moodFilter`, `genreFilter`, `priority`,
`onStatusChange(entry, next)`. It renders the `<li>` and `FilmGridCard` exactly
as today and computes its own `tags` and its own `onStatusChange` closure.

No memoisation yet. This commit exists so the next one stays small. Existing
tests must pass unchanged.

## 3. Make props stable and memoise

- In `useGridWatchStatus`, wrap `changeStatus` and `changeEntryStatus` in
  `useCallback` (dependency: `setWatchStatus`). This relies on `setWatchStatus`
  from `useSyncedWatchlist` having a stable identity — see the open question
  below.
- In `WatchlistGridItem`, compute `tags` with `useMemo` on
  `[entry, moodFilter, genreFilter]`, build the card's change handler with
  `useCallback`, and wrap the component in `memo`.
- Wrap `WatchlistResultsSection` in `memo`. With a stable `queueBeforeSearch`
  and callbacks, opening or closing the dialog and provider-refresh updates then
  skip the grid entirely.

Be clear about what this does and doesn't buy. On a filter change every
surviving card gets new tags, so memoisation doesn't skip them; step 1 and
step 4 are what cut filter-change cost. Memoisation pays off for search typing,
sort changes, marking one film watched, and dialog open/close.

Test: a render-count test that opening the dialog doesn't re-render grid items,
and that marking one film watched re-renders only that item.

## 4. Mount the filter panels only while the dialog is open

In `WatchlistFiltersDialog`, render `WatchlistFilterPanels` only while `isOpen`
is true. The `<dialog>` element and its header stay mounted, so the existing
open/close wiring is untouched.

Checks while implementing: the dialog's close animation and focus restoration
(look at the dialog's CSS and its open/close hook) — unmounting the body must
not cut an exit transition short or lose the scroll-edge state the panels
measure on mount.

Test: with the dialog closed, the panels aren't in the document; opening it
shows them with the current filter state.

## 5. Bound the rendered cards (conditional)

Do this only if, after steps 1–4, filter changes at the user's real list size
are still over target. It's the only step that changes how the page works, so
it needs a decision first.

| Option | Cost it removes | Cost it adds |
| --- | --- | --- |
| **A. "Show more"** — render the first ~60 cards, append more on a button or scroll sentinel; reset on filter change | Filter-change and load cost bounded by page size, whatever the list size | Back-navigation restoration breaks past the first page unless the count is kept (e.g. in session storage), which has to cooperate with the page's popstate-aware scroll handling |
| **B. Windowing** (virtualised rows) | Same, with a stable scroll height | A new dependency; the grid is 6/4/2 columns, so row height and column count must be tracked per breakpoint; the same scroll-restoration interplay |
| **C. `content-visibility: auto`** on each card with `contain-intrinsic-size` | Offscreen layout and paint, with no behaviour change | Doesn't reduce React work or DOM node count, so it helps load and scrolling more than filter clicks |

Recommendation: try C first, since it's a few lines of CSS and zero risk, and
re-measure. Take A if filter clicks are still slow. Avoid B unless lists grow
past a few thousand.

Whichever is chosen, a film marked watched must stay in the grid until the next
filter change (the existing pending behaviour), even if it falls outside the
current page.

## Not doing (for now)

**Optimising the sort or filter functions.** Hoisting mood-strength out of the
comparator would be a micro-win on ~1ms of work. Not worth the code.

**Caching the derivation across filter states.** Same reason: the derivation
isn't where the time goes.

**Reducing the provider filter's double localStorage write.** Two small writes
per provider change; negligible next to rendering.

**Changing the scroll-to-top on filter change.** It's intended behaviour and
unrelated to render cost.

**Moving to a data-fetching or state library.** The state model is fine; the
problem is how much of the tree re-renders.

## Open questions to verify while implementing

- Is `setWatchStatus` from `useSyncedWatchlist` stable across renders? The
  `add`/`remove`/`markWatched` helpers there depend on auth state, so it may not
  be. If it isn't, stabilise it at the source (a ref to the latest auth token)
  rather than working around it in the grid.
- Do watchlist entries keep object identity across store updates that don't
  touch them (e.g. a tone being applied to one film)? Per-item memoisation is
  only as good as that. If entries are recreated wholesale, compare on
  `filmId`, `watchedAt` and the fields the card shows instead.
- What list size is "large" in practice? Step 5 should be sized to the real
  number, not a guess.
- Do the profile numbers match the contributors above? In particular, confirm
  the two commits per filter click before relying on step 1.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- Filter changes, sort changes, search, and marking watched/unwatched behave
  exactly as before, including a just-watched film staying put until the next
  filter change.
- The "N of M unwatched films" subtitle and the dialog's "N of M films match"
  footer are unchanged.
- Back from a film page returns to the same scroll position.
- Re-run the step 0 recordings after each step and note the change in the PR
  description.
