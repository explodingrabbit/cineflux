# Refactors 4: Stores and Sync — Implementation Plan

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

Part 4 of five refactor plans. Each is merged before the next starts, and every
step in all five is behaviour-neutral.

1. Remove and rename: `plans/refactors-1-remove-and-rename-plan.md`
2. Filter state and page split: `plans/refactors-2-filter-state-plan.md`
3. Filter facets: `plans/refactors-3-filter-facets-plan.md`
4. Stores and sync: `plans/refactors-4-stores-and-sync-plan.md` (this plan)
5. UI wiring: `plans/refactors-5-ui-wiring-plan.md`

## Goal

1. Shared state and its persistence are implemented once, so each store module
   holds only its own rules.
2. Background write ordering has a name instead of hand-rolled promise chains.
3. `sync.ts` is split into modules named for what they do.
4. No change to behaviour or stored data.

## Branching

Per `AGENTS.md`: one branch for this plan (`refactors-4-stores-and-sync`),
from `main` once part 3 is merged; one commit per
step. Commit only; don't merge.

## 1. A store primitive for in-memory shared state

Add `createStore(initial)` returning `{ get, set, subscribe, use, reset }`,
where `use()` wraps `useSyncExternalStore`. Its one comment explains why these
stores are module-level: they're shared across components with no common
ancestor. That explanation then comes out of each store.

Migrate the two in-memory stores:

- the panel's open state in `useWatchlistPanel`;
- the sign-in "syncing" flag in `sync.ts`.

Each `__reset…ForTests` export becomes the store's `reset`.

## 2. A persisted variant, and migrate the stored state

Add `createPersistedStore(key, { fallback, validate })` on top of step 1. It
reads lazily on first access (keeping today's SSR-safe hydration), writes on
`set`, and swallows private-mode and quota errors in one place.

Migrate:

- the watchlist store in `lib/watchlist/index.ts`, keeping its derived
  live-entries snapshot and its stable snapshot identity;
- film history in `useFilmHistory`;
- `useLocalStorageState`, which becomes a thin keyed wrapper.

Leave `useUserRegion`'s cache alone unless it fits without bending the
primitive: it stores a timestamp and expires entries.

Constraints:

- **No change to storage keys or stored shapes.** Existing visitors' watchlists,
  history and filter picks must load unchanged.
- **Snapshot identity.** `get()` must return the same object until a `set`,
  or every consumer re-renders on every store notification.

## 3. A named queue for per-film remote writes

In `sync.ts`, replace the hand-rolled promise chains with a small serial-queue
primitive:

- a keyed queue for `serializedByFilmId`, which runs writes for the same film
  one at a time;
- an unkeyed queue for the tone sweep's `toneSweepTail`, which runs one tone
  fetch at a time.

Move the comment explaining the race that per-film ordering prevents onto the
keyed queue's one use.

## 4. Split `sync.ts` by concern

`lib/watchlist/sync.ts` (473 lines) becomes modules named for what they do:

- `signInSync.ts`: the sign-in merge and the syncing flag;
- `remoteWrites.ts`: `putWatchlistEntryRemote` and its per-film queue;
- `enrichment.ts`: backfilling missing details and the missing-tone sweep;
- `providerRefresh.ts`: the stale-provider refresh and its hook;
- `sync.ts` keeps `useSyncedWatchlist`, composing the rest.

Pure moves, after steps 1 and 3 so the moved code is already in its final
form. Drop the comments that only say which section a reader is in. Update the
test mocks in `app/page.test.tsx` and elsewhere that mock `@/lib/watchlist/sync`.

## Not doing

**Shortening `lib/watchlist/merge.ts`'s comments.** They document sync
invariants that code can't express, which is what comments are for.

**A state-management library.** The problem is repeated local plumbing, which
steps 1–3 address with less to learn.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- No step changes a surviving test's expectations, only names and imports. A
  step that needs an expectation changed isn't behaviour-neutral; stop and
  reassess.
- The grid render-count tests in `components/WatchlistHome.test.tsx` (or its
  successors) still pass after step 2. These protect the performance work.
- After step 2, load the app with an existing watchlist, history and saved
  filters in localStorage, and confirm all three load unchanged.
