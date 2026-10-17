# Watchlist Performance, Follow-up — Implementation Plan

## Context

The first watchlist performance plan (double render, `WatchlistGridItem`,
memoisation) is merged, and toggling filters on "What to watch?" still felt
slow. That plan was written from reading the code plus a Node benchmark of the
filter logic, with no browser profile. This one is based on measurements of the
running app.

**Method.** A production build served locally, driven by headless Chromium
(Playwright) with a synthetic watchlist seeded into localStorage (1,000 and
2,000 films, ~80% unwatched, all six mood axes, genres, providers). Posters
were stubbed with a 1×1 JPEG so image decode and network are not included. Each
interaction is click → second animation frame, median of 6, toggling a mood pill
on and off. "×4" means Chromium's CPU throttled 4× to approximate a mid-range
laptop. Google Fonts were mocked for the build only; nothing in the repo
changed.

**What the measurements show.** The React work the first plan targeted is
now small (script ~100–300ms even at 2,000 films). Almost all of the remaining
time is the browser:

1. **`content-visibility: auto` on the grid card is the main cost.** It was
   added to skip offscreen cards, but with it on, narrowing a 2,000-film list
   spends ~4.2s in layout. With it removed, the same step spends ~0.08s. It
   also slows the initial load. Applying it only to cards beyond the first 24
   made no difference, so the cost is not specific to the cards near the
   viewport. Removing the card's and poster's size containers
   (`container-type: inline-size`) while leaving `content-visibility` on did
   not help (narrowing stayed ~4.8s), so it is `content-visibility` itself.
   I did not establish Chromium's exact reason. The first plan's option C
   ("try `content-visibility`") was a mistake: it was already in place.
2. **Every card is still mounted.** Once layout is fixed, widening the filter
   (or the first load) still mounts ~800–1,600 cards: ~2.5s at 1,000 films ×4.
3. **The header's watchlist panel mounts a row for every film while closed.**
   The `<dialog>` is `display: none`, but its list is in the DOM: ~15 nodes per
   film, so ~15,000 nodes at 1,000 films. That is more than the visible grid
   would be even with every card rendered (~12 nodes per card). With it removed
   from the DOM, the remaining toggle time halves at ×4
   (≈800ms → ≈400ms) and opening the filters dialog drops from ≈590ms to
   ≈220ms. It also re-renders and re-sorts every row whenever the watchlist
   changes (from reading the code; not measured).
4. **The filter controls can't respond until the grid has finished.** Filter
   state is stored through `useSyncExternalStore`, so a toggle is a synchronous
   update: the pill's pressed state and the whole grid commit together. A slow
   grid therefore delays the pill's own feedback, and a second click made while
   it renders is not handled until it finishes (714ms later at 2,000 films,
   2.4s at 1,000 films ×4, with only the CSS fix applied).

### Measured results

Median click → paint for a mood toggle, production build:

| Setup | Narrowing | Widening | Initial load → grid |
| --- | --- | --- | --- |
| 2,000 films, baseline | 4.9s | 1.6s | 6.2s |
| 2,000 films, `content-visibility` off | 0.52s | 0.96s | 2.0s |
| 2,000 films, `content-visibility` off + 60-card cap | 0.18–0.19s (either direction) | | 1.2s |
| 1,000 films ×4, baseline | 5.6s | 2.5s | 9.5s |
| 1,000 films ×4, `content-visibility` off | 1.1s | 2.5s | 5.5s |
| 1,000 films ×4, `content-visibility` off + 60-card cap | 0.56–0.70s (either direction) | | 3.4s |
| 2,000 films ×4, off + cap | 0.79–0.94s (either direction) | | 4.7s |
| 2,000 films ×4, off + cap + header rows unmounted | 0.39–0.51s (either direction) | | not measured |

The "`content-visibility` off" rows come from injecting CSS into the built app.
The "+ cap" rows come from a rebuilt app with `content-visibility` deleted and
the grid sliced to 60 cards (no "show more"), a throwaway prototype used only to
measure and never committed.

**Limits of these numbers.** Chromium only (Firefox and Safari untested);
headless with software rendering, which probably overstates paint time;
synthetic data and stubbed posters; the un-throttled rows run on this
container's CPU, so compare rows to each other, not to your machine. About
200–400ms of the remaining ×4 time is neither script, style nor layout (paint
and compositing, most likely), and I could not attribute it further here.

### Measured responsiveness

For step 3. A prototype of the deferral, on top of step 1, in a production
build; median of 5. "Pill shows pressed" is click → the pill's pressed state
painted. "2nd click handled" is how long after a second click, scheduled 40ms
after the first, its pill shows pressed.

| Setup | Pill shows pressed | Grid updated | 2nd click handled |
| --- | --- | --- | --- |
| 2,000 films, step 1 only | 279ms | 279ms | 714ms |
| 2,000 films, step 1 + deferral | 81ms | 459ms | 97ms |
| 1,000 films ×4, step 1 only | 726ms | 726ms | 2,370ms |
| 1,000 films ×4, step 1 + deferral | 212ms | 1,039ms | 263ms |

Two rapid toggles finish in about the same time with deferral (grid settled at
655–719ms vs 673ms at 2,000 films) or slightly sooner (1,746–1,796ms vs
2,177ms at 1,000 films ×4), because React drops the superseded intermediate
render. The cost is that a single toggle's grid update lands later: +180ms at
2,000 films, +310ms at 1,000 films ×4.

The prototype was checked with a render probe: with it in place, no grid card
re-renders before the pill paints; without deferring all three values together,
every card does. As with the other prototypes, it was not committed.

## Goal

1. A filter toggle on a 1,000+ film watchlist paints in well under ~300ms on a
   typical laptop, in either direction.
2. The filter controls respond (the pill shows pressed, the next click is
   handled) in about 100ms even while the grid is catching up.
3. First load of the landing page doesn't scale linearly with list size.
4. No change to behaviour, ordering, copy or layout.

## Branching

Per `AGENTS.md`: one branch for this plan, one commit per step. Steps 1, 2 and 3
are independent and each worth shipping alone; step 4 changes behaviour and
needs a decision on scroll restoration first.

## 1. Remove `content-visibility` from the grid card

In `FilmGridCard.module.css`, delete `content-visibility: auto` and
`contain-intrinsic-height: auto 380px` from `.card`, along with the comment
justifying them (it describes a benefit the measurements don't support).

This is the highest-payoff change: 4.9s → 0.5s narrowing and 6.2s → 2.0s initial
load at 2,000 films, for two deleted lines. No visual change is expected.

Check while implementing: scrolling a long list stays smooth on the machines you
care about. The property was added for scroll and paint cost on offscreen cards,
and I measured filter and load time, not scrolling.

## 2. Don't mount the header panel's rows while it's closed

In `WatchlistPanel`, render the `<ul>` of rows (and compute the searched and
sorted queue) only while `isOpen` is true. Keep the `<dialog>`, its header, and
the search and sort state mounted so a closed-then-reopened panel keeps its
search text and sort mode.

Things to check:

- Focus restoration: `pendingFocusRestore` and `queueListRef` assume the list
  exists after a row action; they only run while the panel is open, so this
  should be unchanged. Confirm.
- `useScrollEdges` on the results container measures on mount and on scroll;
  confirm the edge-fade state is right on first open.
- The dialog has no exit animation (`display: none` when closed), so unmounting
  the rows can't cut one short.
- Opening should still feel instant at 1,000+ films. If mounting 1,000 rows on
  open is itself slow, that's a follow-up (see "Not doing").

Test: with the panel closed, no rows are in the document; opening it shows the
current watchlist; a search typed before closing is still there on reopen.

## 3. Defer the grid's response to filter changes

Keeps the filter controls responsive while the grid catches up. It does not make
the grid faster: the final DOM update of a large grid is still synchronous, so
this complements step 4 rather than replacing it.

In `WatchlistResultsSection`, wrap `queueBeforeSearch`, `moodFilter` and
`genreFilter` in `useDeferredValue`. Use the deferred values for the
search/sort derivation and for the `moodFilter` and `genreFilter` props passed
to the grid. Leave everything else on the live values: the filter bar, filters
dialog, mobile bar, the heading subtitle and the dialog's "N of M films match"
count. Deriving the filtered queue takes 1–3ms, so those stay instant. (The
provider filter isn't a prop of this component; it only reaches it through
`queueBeforeSearch`, so it's covered.)

Constraints:

- **Defer all three values together.** The card tags are computed from the
  mood and genre filters. If only the queue is deferred, every card re-renders
  with the new tags in the urgent pass and the pill gets no faster (measured).
- **Not `startTransition`.** Filter state goes through `useLocalStorageState`,
  built on `useSyncExternalStore`, and React treats those updates as
  synchronous, so wrapping the setters in a transition does nothing.
  `useDeferredValue` works because it acts at render time, on the consumer's
  side. Don't change that hook for this.
- **Show that the grid is catching up.** While
  `deferredQueue !== queueBeforeSearch` (or either deferred filter differs from
  the live one), dim the grid slightly and set `aria-busy` on the section. Apply
  the dimming after a short transition delay so a fast update doesn't flicker.
  The grid lands 180–310ms later on a single toggle, which would otherwise look
  like a missed click.

Things to check:

- The scroll-to-top on filter change runs on the live filter values, so the page
  jumps to the top while the old grid is still showing. Check it looks right; if
  not, key that reset on the deferred values instead.
- The pending-watched reset is also keyed on the live filters, so it clears
  just-watched cards slightly before the grid updates. Confirm a just-watched
  card behaves as before.
- Unmounting the filters dialog's panels while it's closed was also tried on top
  of this and made no difference to the pill (81ms either way), so it isn't part
  of this step.

Test: existing behaviour is unchanged once everything settles (filter, search,
sort and mark-watched tests pass). The "no card re-renders before the pill
paints" guarantee is hard to unit-test, because React Testing Library's `act`
flushes the deferred render too. Check it instead with a temporary render
counter in the grid item, comparing the count when the pill's `aria-pressed`
changes, and don't commit the counter.

## 4. Bound the number of rendered cards

Only worth doing after steps 1–3 if widening and first load are still
slow at your real list size, and it's the one step that changes behaviour.

Render the first 60 cards (ten rows of the six-column grid) with a "Show more"
button that adds 60 at a time, reusing the existing reveal pattern
(`useRevealList` already takes a `step`). Reset to the first page when the
filters, search or sort change. `useRevealList` only reads its initial count on
mount, so reset by remounting the grid, keyed by a signature of those inputs
rather than by the queue array, whose identity also changes when a film is
marked watched.

Open decisions:

- **Back-navigation.** Returning from a film page restores scroll through the
  browser, but a grid that's back to 60 cards can't restore a position past
  them. Either keep the revealed count in `sessionStorage` (and make it
  cooperate with `usePopstateAwareScrollReset`) or accept starting at the top.
- **Just-watched films.** One marked watched stays in the queue until the next
  filter change (existing behaviour). Only visible cards can be marked, so the
  cap shouldn't affect this, but test it.
- The subtitle count ("N of M unwatched films") and the filters dialog's "N of
  M films match" are computed from the full queue and stay correct.

Test: the grid renders at most one page; "Show more" appends; a filter change
resets to one page; marking a film watched keeps it in place.

## Not doing (for now)

**Dropping the card and poster `container-type`.** With `content-visibility`
off, removing the two size containers per card cut layout in the widening case
from ~600ms to ~65ms at 2,000 films, but only about 200ms of total time. The
containers exist so the status chips scale with the poster (`cqw` units), so
this is a design-affecting change. Revisit only if steps 1–4 aren't enough.

**Wrapping the filter setters in `startTransition`.** It has no effect on
`useSyncExternalStore`-backed state; step 3 uses `useDeferredValue` instead.

**Unmounting the filters dialog's panels while it's closed.** Measured with
deferral on: no change to the pill's response (81ms either way). It would only
trim a little re-rendering of closed-dialog chips.

**Windowing (a virtualised grid).** Step 4's page cap gets most of the benefit
with far less code and no new dependency. Reconsider only if lists grow well
past a few thousand films.

**Rendering the header panel's rows lazily as the user scrolls.** Only if step 2
leaves "open panel" slow at your list size.

**Further React memoisation.** The first plan's work is sufficient; React is no
longer the bottleneck.

## Open questions to verify while implementing

- How large is your real watchlist, and which browser and machine do you see the
  slowness on? Chromium on a fast machine will understate Safari or Firefox
  behaviour, and I couldn't test either.
- Does a real poster load change the picture? Posters here were stubbed. With
  hundreds of real images, decode and memory could add cost that these numbers
  exclude.
- Is the remaining ~200–400ms at ×4 (not script, style or layout) real on your
  hardware, or an artefact of headless software rendering? Profile step 1's
  result in your own browser's Performance panel before deciding on step 4.
- Does step 3 feel right with your real list? The pill responds sooner but the
  grid lands 180–310ms later on a single toggle in my measurements. Judge
  whether the dimming cue makes that read as "working" rather than "laggy". The
  combination of steps 3 and 4 wasn't measured: a capped grid commits quickly,
  so the gap may shrink.

## Testing checklist

- `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass after every step (don't
  run `next build` while the dev server is up).
- Mood, genre and provider filters, sort, search, and marking films watched
  behave exactly as before.
- Re-measure in your own browser after each step with your real list, and note
  the numbers in the PR description.
