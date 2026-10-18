# Refactors 2: Filter State and Page Split — Implementation Plan

## Context

Much of the codebase explains itself through comments where the code could
carry the meaning instead. Three causes recur:

- **Dead code with live-sounding comments.** An earlier watchlist list view
  left behind derivations, fields and a hook that only their own tests use.
  Their comments still describe a "list view", a "filters sheet" and an "undo
  window", none of which exist.
- **One idea, several names.** A film just marked watched that stays in the
  grid is `pendingWatchedIds`, `heldIds`, "lingering" and `visitWatchedIds`
  in different places. The three filters do the same things under
  inconsistent names (`moodMatchStrength` vs `genreMatchCount`).
- **Repeated plumbing.** Five modules hand-roll the same external store, four
  hand-roll localStorage reads and writes, four places wire the same modal and
  scroll-lock rule, and each copy re-explains it in a comment.

## Series

Part 2 of five refactor plans. Each is merged before the next starts, and every
step in all five is behaviour-neutral.

1. Remove and rename: `plans/refactors-1-remove-and-rename-plan.md`
2. Filter state and page split: `plans/refactors-2-filter-state-plan.md` (this plan)
3. Filter facets: `plans/refactors-3-filter-facets-plan.md`
4. Stores and sync: `plans/refactors-4-stores-and-sync-plan.md`
5. UI wiring: `plans/refactors-5-ui-wiring-plan.md`

## Goal

1. Filter state travels as one value with one setter, so filter components'
   prop lists say what they do rather than repeating three filters.
2. The landing page's few-films and many-films modes are separate components
   that read top to bottom, without mode checks.
3. No change to behaviour, ordering, copy, layout or stored data.

## Branching

Per `AGENTS.md`: one branch for this plan (`refactors-2-filter-state`),
from `main` once part 1 is merged; one commit per
step. Commit only; don't merge.

## 1. Pass filter state as one `WatchlistFilters` value

Introduce `WatchlistFilters = { mood, genre, provider }` with `NO_FILTERS`.
`useWatchlistFilterState` returns `filters` and `setFilters`, still persisting
to the same four localStorage keys.

- `WatchlistHome`, `WatchlistFilterBar`, `WatchlistFiltersDialog`,
  `WatchlistFilterPanels`, `WatchlistResultsSection` and `WatchlistGrid` take
  `filters` and `onFiltersChange` instead of three values and three setters.
  The leaf panels keep their single-filter props.
- `deriveFilteredWatchlistQueue(watchlist, filters, justWatchedIds)` replaces
  its five positional arguments.

Constraints:

- `filters` must keep its identity until a filter actually changes (memoise it
  in the hook). The deferred grid, the grid held behind the dialog on phones,
  and the memoised grid items all compare by identity.
- `WatchlistResultsSection` defers `filters.mood` and `filters.genre` (or the
  whole `filters` value) together with the queue, as now. Deferring only some of
  them brings back the urgent-pass card re-render.

## 2. Split `WatchlistHome` into few and many

`app/page.tsx` already picks the mode. Have it render `FewFilmsHome` or
`ManyFilmsHome` directly, each with straight-line code:

- **few:** the plain grid, newest first, and the Suggested row. No filter
  state, counts, dialog or scroll reset.
- **many:** filters, dialog, results section and scroll reset.

Shared pieces (the heading subtitle and the just-watched hook) stay shared.
The Suggested row stays a self-contained hook and component, with its
`enabled` option, rather than being folded into `FewFilmsHome`: suggestions
may be added to the many-films home later, which should then only need to
render the row.
Keep the `key={mode}` remount behaviour in `app/page.tsx`. The "few mode
deliberately…" comments go away.

Split `components/WatchlistHome.test.tsx` to match, keeping every case.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- No step changes a surviving test's expectations, only names and imports. A
  step that needs an expectation changed isn't behaviour-neutral; stop and
  reassess.
- The grid render-count tests in `components/WatchlistHome.test.tsx` (or its
  successors after step 2) still pass after both steps. These protect the
  performance work.
- After step 1, load the app with saved filters in localStorage and confirm
  they load unchanged.
