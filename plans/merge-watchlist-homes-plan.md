# Landing page: merge the two watchlist homes and switch on unwatched films — plan

Written against `main` as of 2026-10-12 (HEAD `92b69d5`), with one stashed change (`stash@{0}`, step 1).

All steps go on a single branch, `merge-watchlist-homes`, with one commit per numbered item. Each commit leaves the app in a shippable state. Steps 2–5 don't change behaviour; step 6 does.

## Where things stand

- `app/page.tsx` picks between `SmallWatchlistHome` (1–5 films, watched or not — `isSmallWatchlist` in `lib/watchlist/small-list.ts`) and `ReturningUserHome` (more). Once the list is known, the choice holds for the rest of the visit.
- **`SmallWatchlistHome`:** a "What to watch?" heading ("N unwatched films", or "Nothing unwatched on your list yet"), a plain `WatchlistGrid` sorted by date added, and the Suggested row (`useWatchlistSuggestions` + `WatchlistSuggestions`). No filters, search or sort. Stored filter state is ignored, not cleared.
- **`ReturningUserHome`:** the same heading ("X of Y unwatched films"), the mood bar, filter summary (`FilterControls`) with Clear and More filters, `WatchlistResultsSection` (search and sort), `WatchlistMobileFilterBar` and `WatchlistFiltersDialog`. It also scrolls back to the heading when a filter changes, locks page scroll while the dialog is open, and only starts the region lookup and streaming-service refresh once the dialog has been opened.
- Both use `useGridWatchStatus`, so a film marked watched in the grid stays in place. `SmallWatchlistHome` never resets it; `ReturningUserHome` resets it whenever a filter changes.
- Duplicated between them: the heading, the grid's status handler `(entry, next) => changeStatus(entry.filmId, next, () => entry)`, and the "unwatched, or marked watched and still held" rule (also in `deriveFilteredWatchlistQueue`).

## Steps

### 1. Commit the stashed change
- `git stash pop`, and commit as is: "Hold films marked watched in ReturningUserHome's unwatched total for the visit".
- What it does: `useGridWatchStatus` also returns `visitWatchedIds`, the same set as `pendingWatchedIds` but untouched by `resetPending`. `ReturningUserHome`'s Y counts films that are unwatched or in that set, matching `SmallWatchlistHome`'s count. Test in `useGridWatchStatus.test.ts`.
- Step 5 relies on this: one rule for counting films marked watched, in both modes.

### 2. Share the grid's status handler
- `useGridWatchStatus` also returns `changeEntryStatus(entry, next)`, wrapping `changeStatus(entry.filmId, next, () => entry)`.
- Both pages pass it to their grid. `SmallWatchlistHome`'s Suggested row keeps using `changeStatus`, since a suggestion isn't a watchlist entry yet.
- Test in `useGridWatchStatus.test.ts`.

### 3. Share the "still in the queue" rule
- Export `isQueued(entry, heldIds)` from `lib/watchlist/queue.ts`: unwatched, or marked watched and still held.
- Use it in `deriveFilteredWatchlistQueue` and in `ReturningUserHome`'s Y count.
- Tests in `queue.test.ts`.

### 4. Pull `ReturningUserHome`'s filter controls into their own component
- New `components/WatchlistFilterBar.tsx`: the mood bar, the filter summary (`FilterControls`), and the Clear and More filters buttons. It takes the filter state and an `onOpenFilters` callback.
- Its styles move from `ReturningUserHome.module.css` to `WatchlistFilterBar.module.css`, including the mobile rules that hide the mood bar and the actions.
- Keeps the merged page in step 5 readable.

### 5. Merge the two pages into `components/WatchlistHome.tsx`
- Takes `mode: 'few' | 'many'`. `app/page.tsx` keeps choosing it once per visit; its `Layout` values are renamed to match.
- **Both modes:** the heading, `useSyncedWatchlist`, `useGridWatchStatus`, and Y counted with `isQueued` and `visitWatchedIds`.
- **Few:** stored filters are treated as empty (ignored, not cleared). The plain grid sorted by date added, then the Suggested row. Subtitle "N unwatched films", or "Nothing unwatched on your list yet".
- **Many:** `WatchlistFilterBar`, `WatchlistResultsSection`, `WatchlistMobileFilterBar` and `WatchlistFiltersDialog`. Subtitle "X of Y unwatched films".
- Suggestions stay switched off in many mode: `useWatchlistSuggestions(…, mode === 'few')`.
- Delete `SmallWatchlistHome.tsx`, `ReturningUserHome.tsx` and `ReturningUserHome.module.css`. Update the comments that name them, in `PageHeading`, `WatchlistGrid`, `NewUserHome`, `WatchlistMobileFilterBar` and `WatchlistSuggestions`.
- Update the mocks in `app/page.test.tsx`.
- Side effect: few mode picks up the scroll-to-heading on load. Harmless, since Next already starts a new page at the top.

### 6. Choose the mode by unwatched count
- `isSmallWatchlist` becomes `hasFewUnwatched(watchlist)`: `watchlist.length > 0 && unwatched <= FEW_UNWATCHED_MAX` (still 5). Rename `lib/watchlist/small-list.ts` to match.
- Rewrite its comment. Total films were used so the page couldn't flip mid-visit as films are marked watched; `app/page.tsx` now holds the mode for the visit, so that no longer applies.
- Tests:
  - 20 films with 3 unwatched → few
  - 6 unwatched → many
  - all watched, list not empty → few
  - `app/page.test.tsx` builders that include watched films

## Check by hand
- A list of 3, then a list of 20 with 3 unwatched: no filters, search or sort; the grid, then Suggested.
- A list with 6 or more unwatched: the filters, search and sort, no Suggested row; stored filters still applied.
- In many mode, mark films watched until 5 or fewer are unwatched: the page doesn't switch until the next visit.
- In few mode, add films from the Suggested row past 5 unwatched: the page doesn't switch until the next visit.
- Mark a film watched in either mode: it stays in the grid (until a filter changes, in many mode), and Y doesn't drop until the next visit.
- `yarn lint`, `yarn test` and a typecheck are clean.

## Not in scope
- A shared plural helper for the "N films" wording.
- Changing how suggestions are seeded or the threshold value.

## Decisions
- **Settled:** few unwatched swaps the filters for suggestions; there is no mode with both.
- **Settled:** suggestions are still seeded from the 5 most recently added films, watched or not (watched state never affects suggestions). A long, mostly watched list gets suggestions from whatever was added most recently.
