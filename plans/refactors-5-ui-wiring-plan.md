# Refactors 5: UI Wiring — Implementation Plan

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

Part 5 of five refactor plans. Each is merged before the next starts, and every
step in all five is behaviour-neutral.

1. Remove and rename: `plans/refactors-1-remove-and-rename-plan.md`
2. Filter state and page split: `plans/refactors-2-filter-state-plan.md`
3. Filter facets: `plans/refactors-3-filter-facets-plan.md`
4. Stores and sync: `plans/refactors-4-stores-and-sync-plan.md`
5. UI wiring: `plans/refactors-5-ui-wiring-plan.md` (this plan)

## Goal

1. Opening a modal no longer requires each caller to know the scroll-lock rule.
2. The film page's data loading and loading/error states read as named pieces.
3. No change to behaviour, copy or layout.

## Branching

Per `AGENTS.md`: one branch for this plan (`refactors-5-ui-wiring`),
from `main` once part 4 is merged; one commit per
step. Commit only; don't merge.

## 1. A modal hook that owns the scroll-lock rule (skipped)

Skipped; see "Not doing" below.


Add `useModal()` returning `{ isOpen, open, close, dialogProps }`. `open()`
captures the scroll position synchronously before the dialog shows, and the
hook locks scroll while open and applies light dismiss. It composes the
existing `useControlledDialog`, `useScrollLock` and `useLightDismissDialog`
rather than replacing them.

Migrate the filters dialog (`ManyFilmsHome`), search (`FilmHeaderBar`) and the
where-to-watch sheet (`FilmLinks`). The header's watchlist panel opens from a
global store that captures scroll itself, so `useModal` should accept a
captured position; if that can't be done cleanly, leave the panel as it is.
`FilmLinks` keeps its own fix for crossing the desktop breakpoint.

Checks: background scroll doesn't jump on open or close; focus returns to
the trigger; Escape and backdrop clicks close each modal.

## 2. Film page data and states

In `app/film/[id]/layout.tsx`:

- `useFilmDetails(filmId)` for the film, credits, tone and providers fetches,
  keeping tone independent so the page doesn't wait on it;
- the active tab picked with plain `if`s instead of a nested ternary;
- one component for the three identical loading, error and not-found
  wrappers.

## Not doing

**The modal hook (step 1).** Search and the watchlist panel share one scroll
lock on purpose: switching straight from one to the other happens while the
page is pinned, when the window reports a scroll position of 0, so a separate
lock per modal would capture 0 and lose the visitor's place. Only the filters
dialog and the where-to-watch sheet could move to a per-modal hook, which
would leave two ways of opening a modal side by side and the header still
needing to know the rule. Revisit only with a lock several modals can share.

**A shared SWR options constant.** The repeated `revalidateOnFocus: false,
revalidateOnReconnect: false` options say what they do inline; a named
constant would hide them behind a lookup to save a few lines, and the calls
are independent fetches that may want different settings later.

**A data-fetching library beyond SWR.** Step 2 only reorganises the SWR setup
that's already there.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step
  (don't run `next build` while the dev server is up).
- No step changes a surviving test's expectations, only names and imports. A
  step that needs an expectation changed isn't behaviour-neutral; stop and
  reassess.
- After step 1, open and close every modal on desktop and phone widths and
  check scroll position and focus.
- After step 2, load a film page, switch tabs, and navigate between films:
  the title, tab and scroll behaviour are unchanged.
