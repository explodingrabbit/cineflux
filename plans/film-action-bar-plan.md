# Film action bar — Claude Code handoff

Written against `main` at `f759058` (28 Dec 2026), from reading the code; nothing was run. If the code and this plan disagree, the code wins: check names first, and say so if something differs materially.

Design reference: https://claude.ai/artifact/Wba2FRYCBFL7ikQkwbPRvy, the **"Action buttons"** page: **D1** and **D2** (preview and desktop sidebar, with buttons on), **D3** (two on, side by side), and **B3** and **B4** (all off). Ignore the other frames, which weren't chosen. Use this plan and the app's own styles where they differ from the mockup.

Per `AGENTS.md`: one branch (`film-action-bar`), one commit per numbered step.

## Goal

Replace the large watchlist, watched and upvote buttons in a film's details with one joined bar: a large icon above a small label for each, side by side. All three then carry the same weight, take less room, and no longer look like the "More like this" button below them.

This applies wherever `FilmDetails` is used: the desktop sidebar, the mobile film page, and the preview sheet and panel.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Layout | Buttons joined into one bar, all equal width, sharing the edges between them | Reads as one set of controls |
| "On" state | `Button`'s own: orange edge, tint, icon and label. The icon is also filled | Matches every other toggle in the app |
| Building it | The existing `Button` with `stacked`, joined the way `TonePairToggle` joins its two sides | That already solves the shared edges and the rounded ends |
| Order | Watchlist, Watched, Upvote | Upvote only appears for films opened from a watchlist, so the first two never move |
| Labels | Shorter, and they still change with the state | "On your watchlist" doesn't fit three across |

### States

| Button | Off | On |
|---|---|---|
| Watchlist | Outline bookmark, "Add to watchlist" | Filled bookmark, "On watchlist" |
| Watched | Outline eye, "Mark watched" | Filled eye, "Watched" |
| Upvote | Outline arrow, "Upvote" | Filled arrow, "Upvoted" |

Upvote keeps its current rules: the count shows from 2 ("Upvote · 3", "Upvoted · 3"), and the arrow is filled, but not orange, when only other people have upvoted.

## 1. Extract the joined buttons (no visible change)

`TonePairToggle.module.css` holds the rules for joining buttons: square inner corners, rounded outer ones, a 1px overlap at each shared edge, and the active button raised so its orange edge shows all the way round. Move those into a shared component, such as `JoinedButtons`, and use it in `TonePairToggle`.

- It takes a group label and any number of buttons, and gives them equal widths.
- The outer corner radius can be set: `--radius-full` for the mood filters, `--radius-sm` for the film bar.
- Each button can be wrapped in a `Tooltip`, as `TonePairToggle` does when a side is empty, and still join properly.
- Buttons stay the same height if one label wraps.

Two things the mood filters never needed, because only one side can be on at a time and there are only two:

- **Two "on" buttons next to each other** share a single orange line, not a double one (D3).
- **Focus:** raise the focused button above its neighbours, including "on" ones, so its focus ring isn't partly hidden.

The mood filters must look and behave exactly as before.

## 2. Use it in the film details

**`FilmDetails`**

- Replace the `.watchActions` layout with `JoinedButtons`, holding two `stacked` `Button`s. Clicks do exactly what they do now.
- In the bar, icons are 24px and labels `--text-xs`, with a `--space-1-5` gap and `--space-1` side padding. Each button is about 64px tall. Set this where the bar is used, or as an option on `JoinedButtons`; don't change `stacked` for the mood filters.
- Labels may wrap to a second line rather than overflow. They should fit on one line from 360px wide: "Add to watchlist", the longest, is about 94px in the app's font, and there's about 99px for it.
- Replace the `beforeWatchActions` slot with one for an extra button **at the end of the bar**, and update `FilmPreview`.
- The bar looks the same at every container width, so remove the separate `.watchActions` rules from the container query. Keep the spacing above it as it is now.
- Label the group "Your watchlist and watched status", or similar.

**`UpvoteButton`**

- Render the same `stacked` `Button`. Keep its accessible name with the count, the error `Tooltip` and the `LiveAnnouncement`.
- The tooltip wraps the button in extra elements. Make sure they fill the column, so its width, height and shared edge match the other two.
- Upvote is now against the right edge, so align the error tooltip to the `end`.

**Accessible names.** The visible labels work as they are. Only Upvote needs its own, which it already has.

**Clean up.** `compact` on `Button` is only used by these three buttons. Remove it, and its CSS, if nothing else uses it by then. `Tag` and `MoodTag` still need their own `compact`.

## Out of scope

- The small corner controls on posters, and their tooltips
- "More like this", Share and the links
- The hover panel
- Any change to `Button`'s "on" or hover styles

## Tests

- `JoinedButtons`: renders its buttons in order inside a labelled group. Existing mood filter tests still pass.
- `FilmDetails`: labels, names and pressed state for no status, on the watchlist, and watched; the extra button comes last; without it there are two buttons.
- `UpvoteButton`: existing cases still pass.
- Update the tests that look for the old wording: `FilmDetails.test.tsx` expects "Mark as watched". "Add to watchlist" hasn't changed.

Then `yarn tsc --noEmit`, `yarn lint` and `yarn test`.

## Checks by hand

- [ ] After step 1, the mood filters look the same as on `main`: neither side on, each side on, and a side with no films.
- [ ] Desktop sidebar, mobile film page, preview sheet and preview panel all show the bar, with nothing cut off.
- [ ] Preview from What to watch: three buttons. Preview from a suggestion: two, in the same order.
- [ ] Turn each on and off: the bar and its columns don't change size.
- [ ] Each button on by itself has a complete orange edge, including the middle one and the rounded ends.
- [ ] With Watched and Upvoted both on, one orange line separates them, with no gap or doubled line.
- [ ] Phones at 390px and 360px: one line per label. At 320px, labels wrap neatly if they need to.
- [ ] A two-digit count ("Upvoted · 12") fits at 360px.
- [ ] Tab through the bar with two buttons on: each focus ring is complete.
- [ ] Make an upvote fail (go offline): the message appears beside Upvote and stays on screen.
- [ ] The desktop sidebar still pins and its title still fades as you scroll, since the sidebar is now shorter.
