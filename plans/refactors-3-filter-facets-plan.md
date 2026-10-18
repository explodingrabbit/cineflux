# Refactors 3: Filter Facets — Implementation Plan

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

Part 3 of five refactor plans. Each is merged before the next starts, and every
step in all five is behaviour-neutral.

1. Remove and rename: `plans/refactors-1-remove-and-rename-plan.md`
2. Filter state and page split: `plans/refactors-2-filter-state-plan.md`
3. Filter facets: `plans/refactors-3-filter-facets-plan.md` (this plan)
4. Stores and sync: `plans/refactors-4-stores-and-sync-plan.md`
5. UI wiring: `plans/refactors-5-ui-wiring-plan.md`

## Goal

1. Mood, genre and provider filters share one shape, so a reader learns how
   filtering works once.
2. The ranking order (mood, then genre; provider doesn't rank) is expressed by
   data, not explained in a comment.
3. No change to behaviour, ordering, copy, layout or stored data.

## Branching

Per `AGENTS.md`: one branch for this plan (`refactors-3-filter-facets`),
from `main` once part 2 is merged; one commit per
step. Commit only; don't merge.

## 1. Filter facets

Define one facet shape: `empty`, `isActive`, `matches`, optional `rank`,
`pickedLabels` and `isValid`. Implement it for mood, genre and provider in their
own modules, and export them as an ordered `FILTER_FACETS` list.

- `deriveFilteredWatchlistQueue` filters on every facet and ranks by the facets
  that have `rank`, in list order. The list order replaces the comment
  explaining it.
- `useWatchlistFilterState` validates stored values through each facet's
  `isValid`.

Test: a ranking test that fails if the facet order changes (mood strength
outranks genre count).

## 2. Build the summary pills from the facets

`WatchlistFilterBar` builds its `FilterControls` facets from `FILTER_FACETS`
(`pickedLabels`, plus the per-facet clear behaviour) instead of three
hand-written entries. Copy and order stay as they are. Provider's "Clear"
keeps switching filtering off without forgetting the picks.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- No step changes a surviving test's expectations, only names and imports. A
  step that needs an expectation changed isn't behaviour-neutral; stop and
  reassess.
- Filters still rank as before: the existing queue tests pass unchanged, plus
  the new facet-order test.
