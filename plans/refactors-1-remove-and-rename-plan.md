# Refactors 1: Remove and Rename — Implementation Plan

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

Part 1 of five refactor plans. Each is merged before the next starts, and every
step in all five is behaviour-neutral.

1. Remove and rename: `plans/refactors-1-remove-and-rename-plan.md` (this plan)
2. Filter state and page split: `plans/refactors-2-filter-state-plan.md`
3. Filter facets: `plans/refactors-3-filter-facets-plan.md`
4. Stores and sync: `plans/refactors-4-stores-and-sync-plan.md`
5. UI wiring: `plans/refactors-5-ui-wiring-plan.md`

## Goal

1. No code or comment describes a feature that no longer exists.
2. A just-watched film kept in the grid has one name everywhere.
3. Repeated one-line idioms in the mood filter and the watchlist store have
   names.
4. No change to behaviour, ordering, copy, layout or stored data.

## Branching

Per `AGENTS.md`: one branch for this plan (`refactors-1-remove-and-rename`),
from `main`; one commit per
step. Commit only; don't merge.

## 1. Delete the dead list-view code

Remove, with their tests:

- `lib/watchlist/queue.ts`: `deriveWatchlistQueue`, `WatchlistQueue`, the
  `hiddenCount` and `watched` fields of `FilteredWatchlistQueue`, and the
  `hasGroupedMoodMatches` / `queueFull` / `queuePartial` grouping in
  `SearchedSortedQueue`.
- `lib/watchlist/mood.ts`: `isFullMoodMatch` and `MatchedMoodTag`.
- `lib/hooks/usePendingWatched.ts` and its test.

Rewrite the surviving comments in `queue.ts` so none mention the list view,
filters sheet or undo window.

Check: `grep` each removed name across `app`, `components` and `lib` first;
each should only appear in its own module and test.

## 2. One name for a just-watched film kept in the grid

Pick one term and use it everywhere. Proposed: "just watched".

- `useGridWatchStatus` → `useJustWatchedFilms`; `pendingWatchedIds` →
  `justWatchedIds`; `resetPending` → `releaseJustWatched`.
- `isQueued(entry, heldIds)` → `isQueued(entry, justWatchedIds)`, and the same
  for `countQueued`.
- `visitWatchedIds` → `watchedThisVisitIds`.
- Update comments and test names to match. The hook's opening comment should
  shrink to a sentence once the names carry the meaning.

Rename files with `git mv` so history follows them.

## 3. Name the repeated mood-filter idioms

In `lib/watchlist/mood.ts`:

- `pickedMoodAxes(filter)` for `MOOD_AXES.filter(axis => filter[axis] !== 0)`
  (three copies). Rebuild `pickedMoodAxisCount` and `isMoodFilterActive` on it,
  or inline them where a caller reads better with `.length`.
- `pickedPole(filter, axis)` for `filter[axis] === -1 ? 'negative' :
  'positive'` (two copies).

Keep the `-1 | 0 | 1` encoding: it's stored in localStorage, and replacing it
would need a migration.

## 4. One function per change to a stored film

In `lib/watchlist/index.ts`:

- `updateFilm(filmId, change)` for the six copies of
  `setStore(prev => prev.map(e => (e.filmId === filmId ? … : e)))`.
  `markWatched`, `markUnwatched` and the tone, genres, runtime and providers
  setters become one-liners over it.
- `watchStatusOf(entry)` for `entry.watchedAt ? 'watched' : 'toWatch'` (in the
  store hook and `WatchlistGrid`).

Constraint: `updateFilm` must leave every other entry's object identity
untouched. The memoised grid items depend on it, and the existing
"re-renders only the card of a film marked watched" test covers it.

## Not doing

**Replacing the mood filter's `-1 | 0 | 1` encoding.** It's stored, so it would
need a migration. Step 3's helpers give the readability without it.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- No step changes a surviving test's expectations, only names and imports. A
  step that needs an expectation changed isn't behaviour-neutral; stop and
  reassess.
- The grid render-count tests in `components/WatchlistHome.test.tsx` still pass
  after step 4. These protect the performance work.
