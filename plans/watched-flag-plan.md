# Cineflux: "Watched" flag for the watchlist — implementation plan

Standalone handoff plan. It does not assume access to the live codebase beyond what is described here, so check the current watchlist item shape, storage key and panel structure before starting.

## Goal

Let users mark a film on their watchlist as watched, so the watchlist stays a tidy queue of things still to watch. Nothing is deleted when a film is marked watched: it moves out of the way and can be brought back.

The primary purpose is queue hygiene. Keeping a light record of what has been watched is a side effect, not a feature.

## Why now

Cognito sign-in and syncing to the remote watchlist table are already implemented, so watchlist items now exist in two places: localStorage and the remote table. Adding a field is therefore a change to persisted data, not just local state. It is still small, but existing items in both stores will have no `watchedAt`, and every path that reads, writes or merges items has to handle that.

Verify against the current code how signed-in and signed-out users read and write the watchlist, and how the sync-on-sign-in merge is implemented, before starting.

## Behaviour

### Data

- Each watchlist entry gets an optional `watchedAt` timestamp. Empty means unwatched.
- A timestamp rather than a boolean, because it carries the state and the date in one field. That leaves room for a watched date or sorting later without a migration, while the UI stays a simple toggle.
- Existing saved entries have no `watchedAt` and must be treated as unwatched. The change is additive, so check whether the existing storage key needs a version bump or whether tolerant reading is enough. Prefer whichever avoids discarding users' saved watchlists.
- `addedAt` is never modified by watching or un-watching. Un-watching a film returns it to its original position in the queue.

### Watchlist panel (header popup)

- The main list shows unwatched films only, as it does today.
- Each film row gets a toggle button to mark it as watched.
- Below the main list, a collapsed "Watched" section holds watched films, with a count in its heading. It is hidden entirely when there are none.
- Rows in the Watched section have the same toggle, now acting as "Mark as unwatched", which returns the film to the main list.
- Watched films are ordered most recently watched first.
- Marking a film watched should not make it vanish abruptly. Either keep the row briefly in place before it moves, or show a short undo. The panel is small and accidental clicks are easy.
- The header bookmark icon's count (if it shows one) should reflect unwatched films only, since that is the queue.
- Clicking a film to navigate to its page keeps working from both sections.

### Film detail page sidebar

- The sidebar already has an "Add to watchlist" action with an "on watchlist" state. When the film is on the watchlist, add a second toggle for watched state.
- When the film is watched, the sidebar shows a clear "Watched" state, so it does not read as still needing to be watched.
- The toggle only appears for films that are on the watchlist. Marking a film watched does not add it to the watchlist. Reason: doing so would turn the feature into a general viewing log, which is out of scope. If this feels wrong in use, revisit it deliberately.
- Sidebar and panel must always agree, including when the panel is open while the film page is showing and after a page reload.

### Icons and wording

- Use plain user-facing language: "Mark as watched" and "Mark as unwatched", with "Watched" as the state label.
- Keep to Phosphor Icons in the outline/filled toggle pattern already used for the bookmark. Bookmark and star are already taken (watchlist and ratings), so use something distinct such as an eye or a check. Pick one and use it in both places.

### Accessibility

- Toggles are real buttons exposing their pressed state, with labels that include the film title in the panel, since each row has one.
- When a row moves between sections, keyboard focus must not be lost. Move it somewhere sensible, such as the next row or the section heading.
- The collapsed section must be operable and announced correctly by keyboard and screen reader.

## Sync and remote storage (now in scope)

- **Remote items:** the watchlist table's item shape gets the same optional `watchedAt`. Existing remote items without it are read as unwatched. No backfill should be needed if reads are tolerant. Confirm there is no strict schema validation on read or write that would reject or drop the field.
- **Signed-in toggles:** marking or un-marking watched must persist through the same path as other watchlist changes for signed-in users (whatever the current write mechanism is), and update local state the same way add and remove do. A failed remote write should behave like a failed add or remove does today, not leave the UI showing a state that was never saved.
- **Sign-in merge:** the agreed merge is a union by filmId with the earliest `addedAt` winning conflicts. Extend it so that if either side has a `watchedAt`, the film is treated as watched. If both have one, keep the earlier. Local-only and remote-only films carry their `watchedAt` across unchanged.
- **Un-watching:** once a user is signed in, un-watching is just a normal write of an empty `watchedAt`, so it propagates like any other change. The one case the merge can't resolve is un-watching on one side before sign-in, where the other side still says watched. The merge can't tell which was later, so watched wins. That is acceptable, and fixing it would need a per-field `updatedAt`, which stays deferred alongside removal-tombstone work.
- **Second device:** a device that already has the watchlist loaded should pick up watched changes the same way it picks up adds and removals today. Don't add new refresh behaviour for this feature.

## Out of scope

- A watched date shown anywhere in the UI
- Ratings, notes or rewatch counts tied to watching
- Any stats or history view
- Marking a film watched when it isn't on the watchlist
- Filtering or sorting controls and a full watchlist screen (still excluded)
- Any effect on suggestions or recommendations. Watched state stays on the watchlist side only
- Resolving un-watch conflicts at sign-in (watched wins; a per-field `updatedAt` is deferred with any removal-tombstone work)
- Any social, sharing or collaborative behaviour (product constraint)

## Suggested order of work

1. Add the optional field to the watchlist item shape (local and remote) and make reading tolerant of older saved items in both.
2. Add the watched/unwatched action to the shared watchlist logic, covering both signed-out (local) and signed-in (remote) paths, so the panel and sidebar use the same state and cannot drift.
3. Extend the sign-in merge with the "either side watched means watched" rule.
4. Panel: split into queue and collapsed Watched section, add the per-row toggle, header count, and undo or delayed move.
5. Sidebar: add the watched toggle and watched state for films on the watchlist.
6. Accessibility pass, particularly focus handling when rows move.

## Checks before calling it done

- Existing saved watchlists load unchanged, with every film unwatched.
- Marking watched in the panel updates the sidebar on that film's page, and the reverse, without a reload.
- State survives a reload, both signed out and signed in.
- Signed in: a watched toggle is still there after signing in on a second device or browser.
- Sign-in merge: a film watched locally and unwatched remotely (and vice versa) ends up watched, with no duplicates and the earliest `addedAt` kept.
- Existing remote items without `watchedAt` load as unwatched.
- A failed remote write doesn't leave the UI showing the wrong state.
- Un-marking a film returns it to its original position in the queue.
- Removing a watched film from the watchlist still works from wherever removal exists today.
- The header count shows unwatched films only.
- Both toggles are fully usable by keyboard.
