# Cineflux: Unwatched / Watched chips in the watchlist panel — implementation plan

## Goal

The watchlist panel lists watched and unwatched films together. Now that a film can be saved as watched without ever being queued, the list holds films that were never on a watchlist, so the mix makes less sense. Two chips at the top split the panel into **Unwatched** and **Watched**.

The panel stays a quick list. Mood and genre filtering stay on the "What to watch" landing page.

## Behaviour

### Chips

- Two chips, **Unwatched** and **Watched**, each with a count. Counts are of the whole list, not narrowed by search.
- Unwatched is selected when the panel first loads. The selection then persists while the page lives, as search and sort already do.
- A chip's list is the entries without `watchedAt` (Unwatched) or with it (Watched), whether or not the film was ever queued.
- Chips are interactive, so they keep an edge. The selected chip is filled.
- Switching chips resets the results scroll to the top, as a search or sort change does.
- The chips are tabs in effect. Expose them as a tablist with the list as the panel, or as toggle buttons with `aria-pressed`. Pick one and keep it consistent with the rest of the app.

### Search and sort

- Search runs across both chips. A miss on the active chip that has matches in the other shows "N match(es) in Watched" (or Unwatched) as a text button that switches chips.
- The toolbar's "N of M films" count refers to the active chip.
- Sort menu: no change. Same options, same default.

### Row actions

No change. The eye and X stay on every row, always visible, with the same labels.

Because a row now leaves the active chip when it is marked watched or unwatched, and when it is removed, all three actions need the panel's existing focus restore, so keyboard focus is never dropped onto the page behind.

### Header

"What to watch?" moves out of the controls area and into the header, beside the close button, so it reads as navigation rather than a third filter. The dialog shell already has a trailing slot for this.

### Empty states

- Unwatched, nothing queued: "Nothing to watch yet. Films you add to your watchlist will show up here."
- Watched, none yet: "Films you mark as watched will show up here."
- A search with no matches anywhere keeps the current "No films match" message with its "Clear search" button.
- A film list that is empty overall keeps today's single empty message and hides the chips.

### Unchanged

The sync footer, the row layout, how rows open a film, and the sign-in prompt.

## Steps

One commit per step, on one branch. The branch comes off the watched-without-watchlist branch, since the Watched chip depends on films saved straight as watched.

1. **Extract a shared count chip.** Behaviour-neutral. The genre chip is a button with a label and a count pill, and nothing about it is genre-specific. Replace it with a content-agnostic count chip used by the genre filter, so the panel can share it. The genre chip then has no other caller, so delete it rather than keep a wrapper.
2. **Chips and filtering.** Add the view state, the two chips with counts, and the partition. Reset scroll on chip change. Scope the toolbar's "N of M films" count to the active chip, and add the per-chip empty states, so the panel is never left showing a wrong message between commits.
3. **Search across both chips.** The cross-chip hint on a miss.
4. **Focus restore.** Route mark watched, mark unwatched and remove through one handler that arms the focus restore.
5. **Header link.** Move "What to watch?" into the dialog's trailing slot and remove its controls row.

Tests go in the same commit as the behaviour they cover: chip counts, the partition for queued-then-watched and watched-only films, the cross-chip hint and its switch, focus restore on each action, and each empty state.

## Open points

- The X on a Watched row still reads "Remove from watchlist", which is slightly off for a film never queued. Left alone for now.
- The Watched chip has no "recently watched" sort, since the sort menu is unchanged. `watchedAt` is there if that is wanted later.
- Chip counts are not narrowed by search. If that turns out to hide matches, narrowing them is a small change.
- The panel title stays "Watchlist". A rename is deferred.
