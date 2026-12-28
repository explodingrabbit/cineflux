# Film preview and film sharing — Claude Code handoff

Written against `main` at `8848d2e` (26 Dec 2026), from reading the code; nothing was run. If the code and this plan disagree, the code wins: check names first, and say so if something differs materially.

Design reference: https://claude.ai/artifact/Wba2FRYCBFL7ikQkwbPRvy, the **"Film preview"** page. Ignore "Earlier options". The mockups use the app's real sizes and colours, but the app's components still win. Posters, provider logos, taglines, ratings and reasons are placeholders.

| Frame | Shows |
|---|---|
| A1, A2 | Mobile sheet, from What to watch (with Upvote) and from a suggestion (with "Why this film") |
| A3 | The Links sheet open over it |
| B1, B2 | Desktop preview beside the card, on What to watch (with Upvote) and on a film page |
| B3 | Full film page with Share |

Per `AGENTS.md`: one branch (`film-preview`), one commit per numbered step, each leaving the app shippable.

## Goal

1. **Preview a film without loading its suggestions.** Deciding what to watch is a different job from finding similar films, but today every film click opens the full page and runs the suggestions.
2. **Give touch users what hover gives desktop users:** the reason, the details, and the watchlist, watched and upvote buttons.
3. **Share a film.**

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Code | One `FilmDetails` component renders the sidebar, the mobile film page and the preview. It lays itself out by the space it has, not the screen's width | The preview is the mobile layout, so there should be one copy of it |
| Clicking a poster | Opens a preview. "More like this" in the preview opens the full film page | One rule, on every device |
| Mobile | A bottom sheet, over a dimmed page | Matches the app's other sheets |
| Desktop | A small panel beside the clicked card. The page stays usable | Close to the click, and in the same spot as the hover panel |
| Scrolling on desktop | Closes the preview | It's a quick look, not a second page |
| URL | **Doesn't change.** No intercepting or parallel routes | The preview is too brief to need one. It also avoids the page underneath, which reads its film from the URL, switching films |
| `/film/[id]` | Still redirects to `/theme`. Canonical metadata stays as it is | A separate details-only page was designed and dropped |
| Desktop links | Each icon is its own link | A mouse can hit a 32px icon, so there's nothing to expand |
| Mobile links | The existing compact row, opening the existing Links sheet | The icons are too small to tap one by one |
| Share | In the preview and on the full film page. Always shares `/film/[id]`. No sign-in | A film link is public. The short link keeps working if that page ever changes |
| Upvote | In the preview, but only when it's opened from a watchlist grid: What to watch or a shared watchlist | An upvote belongs to a watchlist, so a suggestion has nothing to upvote |

### What opens what

| Click a film in | Opens |
|---|---|
| What to watch grid, including the "Not scored yet" group | Preview |
| Shared watchlist grid | Preview |
| What to watch's Suggested row | Preview, with its reason |
| Theme, lineage, people and series suggestions on a film page | Preview, with its reason if it has one |
| History strip, Search, Watchlist panel | Full film page, as now |
| "Or start with a popular film" on the first-visit page | Full film page, as now: that page promises suggestions |

Ctrl, Cmd, Shift and middle clicks, and "open in new tab", behave like any link. Keep each card's real `href` and only call `preventDefault` on a plain click.

### Which version shows

- **768px or narrower, or no hover-capable pointer:** the sheet. Use the same `(hover: hover) and (pointer: fine)` query as the hover panel.
- **Otherwise:** the panel beside the card.
- **Hover-capable, but no CSS anchor positioning:** use the sheet's dialog.

`DialogPanel` at its `compact` size is a bottom sheet at 768px or narrower and a centred card above it. A tablet therefore gets a centred card, which is fine.

## 1. Extract the shared film details (no visible change)

`FilmDetailsLayout.tsx` holds the data hook, markup and styles for a film's details. The preview is the phone version of the same thing, so extract all three and reuse them, rather than building a lookalike. Split this step into two commits if that's easier to review: the move, then the switch to container queries.

- Move `useFilmDetails` to `lib/hooks/useFilmDetails.ts`. Keep the same SWR keys, so the preview and the full page share one cache. It fetches details, credits, watch providers and tone. **It must never fetch `/paths`, `/lineage` or `/people`.**
- Move the `WatchlistEntry` builder out beside it.

**`components/FilmDetails.tsx`** takes everything from the title to the links, **with its layout**: the title, director, synopsis, facts, tags, watch buttons and `FilmLinks`, plus their rules from `layout.module.css`, including the phone grid. It's given the film, status and `onStatusChange`, and has places for what differs:

| | Full film page | Preview |
|---|---|---|
| Poster | `CondensingPosterHeader`, as now | A plain `FilmPoster` with the status badge |
| Title | `h1` | `h2` |
| Beside the title | Nothing yet; Share in step 2 | Share and Close |
| Above the synopsis | Nothing | "Why this film" |
| Above the watch buttons | Nothing | "Upvote" |
| End | Nothing | "More like this" |

The page keeps what only a page needs: the column and its background, sticky positioning, `trackSidebarBody`, the pinned poster bar, scroll reset, loading and error states, and the suggestions.

**Switch its layout from screen width to container width.** The phone layout is currently behind `@media (max-width: 768px)`, so a 390px panel on a wide screen would get the sidebar layout. Put a named inline-size container around the details, and use container queries instead:

| Container width | Layout | Where |
|---|---|---|
| Under about 260px | Stacked, as in the sidebar now | Desktop sidebar (228px) |
| 260px and over | Poster beside the facts, as on phones now | Phones (288px at the narrowest), the sheet, the panel |
| Over about 448px | The same, with the 96px poster and larger title | Film page at 481–768px |

The wider container gets the phone layout, which looks backwards; say so in a comment.

- Convert `Synopsis`' phone rules, and `compactOnMobile` on `Tag`, `MoodTag` and `Button`, the same way. All are used only in the film details today, so nothing else changes. Rename `compactOnMobile`, since it's no longer about mobile.
- Convert `FilmLinks`' switch between its groups and its icon row too. Its `matchMedia('(min-width: 769px)')` effect closes the Links sheet when the row disappears, so base that on the row disappearing rather than the screen width.
- Leave the page-level rules (sticky, bleed, `data-fits`, `CondensingPosterHeader`) as media queries.
- The markup relies on `display: contents` in the phone grid. Keep that structure so the grid areas still work.

Container queries can affect sticky and stacking. If putting the container around the sidebar breaks the pinned poster bar or its background and there's no clean fix, stop and say so rather than duplicating the layout.

The full film page must look and behave exactly as before at every width.

## 2. Share a film

**Shared logic.** Move `shareOrCopy`, `canShareNatively` and `ShareOutcome` from `lib/watchlist/shareLink.ts` to a general module such as `lib/share.ts`. They already work for any URL. Commit the move separately if that's cleaner.

**`ShareFilmButton`**, icon only (`ShareNetworkIcon`, bold), in two looks:

- **Plain:** 32px, no border, matching `DialogPanel`'s close button. For the preview.
- **Bordered:** 36px, `--radius-sm`, `--color-control-bg`. For the full film page.

Behaviour:

- Shares `window.location.origin` + `buildFilmPath(id, title)`, with no tab on the end.
- Phones and tablets open the device's share menu; desktop copies. `canShareNatively` already decides this.
- `copied`: the tooltip shows "Link copied" for 2 seconds, and `LiveAnnouncement` says it.
- `failed`: the tooltip shows "Couldn't copy the link".
- `shared` and `cancelled`: nothing.
- Label: "Share *Stalker*". On desktop the tooltip reads "Share" on hover and focus. `Tooltip` currently does either hover or a controlled message, so extend it to do both.

**Full film page.** Put the bordered button at the right of the title row in the sidebar, on desktop and mobile (B3). Leave room so a long title wraps instead of running under it. It scrolls with the title; don't add it to the condensed poster bar.

Use `FilmDetails`' place beside the title, which the preview's Share and Close will use too. **Watch out:** `trackSidebarBody` measures where the title ends with `h1.nextElementSibling`. Putting the `h1` in a row with Share, or Share straight after it, breaks the pinned sidebar's offset and the title's fade. Update that measurement to use the title row.

## 3. Preview content

A new `FilmPreview` component renders `FilmDetails` with the preview's extras filled in. The sheet and the panel both wrap it. It should hold little markup or CSS of its own: if you're restyling the title, facts, tags or watch buttons for the preview, change `FilmDetails` instead.

In order (A2, B2):

1. **Poster**, 80px wide, with the status badge. Beside it: title and year, "Directed by…", runtime, rating and vote count, genres, mood tags.
2. **"Why this film"**, only when there's a reason. Style it like the hover panel's reason, tinted with the section's accent. Theme, lineage and people keep their own colours; sections without one get the neutral wash.
3. **Synopsis**, clamped to 2 lines with an inline "More". The tagline shows only once expanded.
4. **"Upvote"**, or "Upvoted" once you have, full width, in the compact `Button` size. Watchlist grids only (see below).
5. **"On your watchlist" and "Mark as watched"**, side by side, in the compact `Button` size.
6. **Links** (steps 4 and 5).
7. **"More like this"** with `CaretRightIcon`: a full-width link that looks like the standard, non-compact `Button`. It goes to `buildFilmPath(id, title)`.

Share and Close sit together at the top right, clear of the title.

Notes:

- The compact layout, tags, synopsis and buttons all come from step 1's container queries. No "compact" prop is needed.
- Share the hover panel's reason block as one component, rather than copying its styles.
- `Synopsis` hard-codes `--color-ink-850` behind "More". Use the same colour for the preview's background.

**Loading.** `FilmDetails` needs to accept a film with only some fields. Show the title, year, poster and reason at once from the card's own data. Hold space for the rest so the preview doesn't jump. If the details fail, keep what's there, show "Couldn't load the details." and leave "More like this" working.

**Status changes.** Use the **same handler the card uses**, not a new one:

- What to watch goes through `useJustWatchedFilms`, which keeps a just-watched film in the grid. Calling the plain setter would make the film vanish.
- The shared page has its own handler and status lookup.
- Suggestions use `PathSection`'s `changeStatus`.
- Only the full page builds a complete entry today. If details have loaded, the preview can too; otherwise fall back to what the card would save.

**Upvote.** Show it whenever the grid was given `upvotes`, and leave it out otherwise. Use that same `UpvotesState`, so the preview and the poster's toggle always agree. Don't call `useUpvotes` again.

| State | Button |
|---|---|
| No upvotes | Outline `ArrowFatUpIcon`, "Upvote" |
| Only others' | Filled arrow, "Upvote", neutral |
| Yours included | Filled arrow, "Upvoted", `Button`'s active (orange) style |

- From 2 upvotes, add the count: "Upvote · 3" or "Upvoted · 3". This is the poster toggle's rule.
- The wording changes with the state, as "Mark as watched" and "Watched" do beside it. Use `Button`'s `isActive`, as those do. The accessible name starts with the visible word and spells out the count, such as "Upvoted, 3 upvotes".
- The poster's `UpvoteToggle` has no visible word, so its label stays as it is.
- If saving fails (`failedFilmId`), show "Couldn't save your upvote" the way the poster does, and announce it. While the preview is open, show it only there, not on the poster too.
- **Signed out**, `toggleUpvote` already opens `SignInPromptDialog`. It must open **on top of** the preview: "Not now" returns to the preview, and signing in adds the upvote. On mobile, Back shouldn't leave the page with the prompt still showing.
- After signing in, the upvotes reload and "Upvoted first" can move the card to the other group. If that closes the preview, that's fine.

**Where it lives.** Follow the hover panel's pattern: `WatchlistGrid` and `PathSection` each own one preview for all their cards. That gives it the right handler, reason and accent for free. `WatchlistGrid`'s cards are memoised, so the open handler must keep its identity.

## 4. Mobile sheet

Wrap `FilmPreview` in `DialogPanel` (`compact`), opened through `useControlledDialog`, with `useScrollLock`.

- `DialogPanel` always renders a title row. Here the film's title sits beside the poster, so add a way to hide that row while keeping the dialog's accessible name.
- Swipe-down-to-close lives on that row. Keep it working from the top of the sheet, but not from the synopsis, which needs to scroll.
- If the content is taller than the sheet, all of it scrolls except Share and Close, which stay at the top right.
- Share and Close are drawn at 32px. Give each a hit area as close to 44px as fits **without overlapping**.

**Links.** Reuse `FilmLinks`' compact row and its sheet. Two changes to the row, which also apply to the full film page on mobile:

- Show at most two provider icons plus a "+N" when there are more than three. Show all three when there are exactly three, if they fit. Today a fourth pushes the arrow out of view.
- The arrow must be visible at 360px and 390px wide. Tighten the gap from 8px to 6px if needed.

**Back closes one layer at a time.** `useHeaderSheet` already does this for Search and Watchlist, and its comments explain the traps. Reuse the approach, and extract the shared part rather than copying it:

- Opening the preview pushes an entry with the page's own URL. Opening Links from it pushes a second.
- Back with Links open closes Links only. Back again closes the preview. A third leaves the page.
- Close, Escape, swipe and backdrop taps remove the matching entry.
- **"More like this" replaces the preview's entry**, so one Back from the new page returns to the page you were on, not to a reopened sheet.
- A reload on one of these entries doesn't reopen the sheet, and Back still takes one step.
- Use a different state key from `cinefluxSheet`, and check that the two `popstate` listeners ignore each other's entries.
- `FilmLinks` pushes no entry today. Adding it there also fixes Back on the full film page.

**Hover controls on touch.** `WatchStatusControls` and `UpvoteToggle` reveal on `*:hover` with no device check. Until now a tap left the page, so it didn't matter. With a sheet, the tapped card keeps `:hover` after it closes, leaving live buttons under the next tap. Put those reveal rules behind `(hover: hover) and (pointer: fine)`, as `PosterCard` already does. Keep the `:focus-visible` rules ungated.

After this step touch devices have the preview, and desktop still opens the full page.

## 5. Desktop panel

About 390px wide, `--radius-md`, `--color-ink-850`, a 1px `--color-ink-700` border and the hover panel's shadow.

**Position**

- Anchor it to the card with the `anchorName` that `useHoverPanelTrigger` already sets. Same side, margin and flip as `HoverPanelFrame`, so a click seems to grow the hover panel into the preview.
- Render it in the top layer, so a scrolling row can't clip it. `popover="auto"` also gives you Escape and outside clicks, **but opening the sign-in prompt, a modal dialog, would close it**. `popover="manual"` with the handling `HeaderPopover` does by hand avoids that. Either way, clicks and Escape inside the prompt must not close the preview.
- **Keep it fully on screen**, below the sticky header (`--film-header-height`) and 16px from the edges, shifting up or down as needed. Scrolling closes it, so people can't scroll to reach a hidden part. Check whether CSS alone does this; if not, measure and clamp.
- Give it a maximum height that fits, and let the content scroll inside with `overscroll-behavior: contain`.

**The open card** keeps its hover background and border while its preview is open.

**It closes when:**

- the page, or the card's own row, has scrolled more than **40px** since it opened. Ignore scrolling inside the preview.
- you click outside, press Escape or press Close
- you click the same card again
- its card leaves the page, for example when a filter changes or you remove the film from your list

Clicking another card moves the preview there in **one** click. An outside-click handler can swallow that click, or reopen the card you meant to close, so test both.

**No history entry on desktop.** If closing on scroll called `history.back()`, the browser could restore the old scroll position and make the page jump.

**Hover panel.** Hide it while a preview is open. Closing returns focus to the card, and `useHoverPanelTrigger` opens on focus, so make sure that doesn't pop the hover panel back up.

**Focus**

- `role="dialog"`, labelled with the film's title, and **not** modal: no focus trap, no `aria-modal`.
- Opening moves focus into the panel. Escape and Close return it to the card's link, with `preventScroll`.
- An outside click or a scroll doesn't move focus, unless focus was inside the panel.

**Links.** The one part that differs from the mobile layout. Add it as a variant of `FilmLinks`' icon row, chosen by a prop, and share the provider grouping, external links and icon styles that are already there:

- One row of 32px round icons: providers, a divider, then TMDB, IMDb, Wikipedia and Letterboxd. No "Links" label and no arrow.
- Provider icons open TMDB's watch page, as the tiles do now. Keep the order: free, stream, rent or buy. A provider in more than one group appears once, under the first.
- Show up to four providers, or three plus "+N". "+N" opens the same watch page.
- Each has a `Tooltip`: the site's name, or the provider and how it's offered, such as "Netflix · Stream".
- Labels include "opens in a new tab".

## Out of scope

- A details-only page at `/film/[id]`, or any change to its redirect or metadata
- Changing the hover panel's content. If the reason moving from the top of the hover panel to the middle of the preview feels jumpy, the fix is to reorder the hover panel. Decide after using it
- Previews from Search, the Watchlist panel or the history strip
- Previous and next buttons
- Upvoting from a suggestion's preview or the full film page
- Restyling the Links sheet. Its 20px corners and bottom Close button don't match `DialogPanel`'s 12px and X, which will be more noticeable with one over the other
- The TMDB logo being cropped by its circle on the links row

## Check with Ben if

- **The location prompt appears.** Providers need a region, and `useUserRegion` may ask for location. On What to watch that's currently delayed until the filters are opened. A first preview would now trigger it. Default: allow it, as film pages already do.
- **The JustWatch credit is a concern.** The desktop preview shows provider icons with no credit beside them, relying on the site footer's. Default: ship it that way.

**Worth knowing:** What to watch's Suggested row reuses suggestions saved from earlier film page visits. Fewer full page visits means fewer saved suggestions and more TMDB fallbacks. Nothing to build, but watch its quality.

## Tests

- `FilmDetails`: renders the same content for the page and the preview, and nothing in the optional places when they're not given. jsdom doesn't apply container queries, so check layout by hand.
- `useFilmDetails`: never requests `/paths`, `/lineage` or `/people`.
- Card click: a plain click opens the preview and doesn't navigate; Ctrl, Cmd, Shift and middle clicks aren't intercepted; Search, the history strip, the Watchlist panel and popular films still navigate.
- Preview: shows the reason only when there is one; shows card data before details load; keeps "More like this" if they fail.
- Status: marking watched from the preview on What to watch keeps the film in the grid; the shared page uses its own handler.
- Upvote: shown from What to watch and the shared page, never from suggestions; each state; the preview and poster stay in step; a failed save shows its message once; signed out, the prompt opens without closing the preview, "Not now" returns to it, and signing in adds the upvote.
- Share: each outcome; the URL has no tab; no sign-in prompt. Existing watchlist share tests pass after the move.
- History, mobile: Back closes Links, then the preview, then leaves; "More like this" then Back returns to the original page; a reload doesn't reopen; Search and Watchlist sheets still behave.
- Desktop: closes past 40px and not before; ignores scrolling inside; moves to another card in one click; the same card closes it; closes when its card unmounts; adds no history entry; focus returns without opening the hover panel.
- Links: the "+N" count; the provider's group in the tooltip and label.

jsdom doesn't support the popover API or anchor positioning, so expect to stub the first and check the second by hand.

## Checks by hand

- [ ] Network tab: previewing a film never seen before makes no suggestions request, on touch or desktop.
- [ ] iPhone Safari and Android Chrome: open the preview, open Links, then use the Back gesture. Each closes one layer, and the page doesn't jump.
- [ ] iPhone: after closing the sheet, no watched or upvote buttons are left showing on the card you tapped.
- [ ] A small phone (360 × 640), with an expanded synopsis, once with a reason and once with Upvote: everything can be reached by scrolling, and Close stays in view.
- [ ] iPhone, signed out: tap Upvote on a shared watchlist's preview, sign in, and the upvote is there.
- [ ] iPad: the preview opens as a centred card.
- [ ] Desktop at 1280 × 720 and 1440 × 900: preview films in the first and last columns and the bottom row. Nothing is cut off or hidden under the header.
- [ ] Preview a film partway along a scrolling suggestion row, then scroll the row: it closes.
- [ ] Nudge the trackpad: it stays open. Scroll properly: it closes, and the page doesn't jump back.
- [ ] Hover a card, then click it: the change from hover panel to preview feels like one movement.
- [ ] Firefox, Safari and Chrome: the preview sits beside its card, or falls back to the dialog.
- [ ] Remove a film from your watchlist in its preview on What to watch: the preview closes cleanly with its card.
- [ ] Keyboard only: Tab to a card, Enter, use every control, Escape. Focus is back on the card and no hover panel appears.
- [ ] VoiceOver: the preview is announced with the film's title, and each link says where it goes.
- [ ] Paste a shared link into a messaging app: the preview card shows the film, despite the redirect to `/theme`.
- [ ] After step 1, compare the full film page with `main` at 320, 390, 480, 600, 768, 769, 1024 and 1440px wide: no differences.
- [ ] On desktop, scroll a film page with a short synopsis and one with it expanded: the poster still condenses, the title still fades, and the sidebar still pins. Check again after adding Share.
- [ ] At the end, the full film page looks the same as before, apart from Share and the shorter links row on mobile.
- [ ] At 390px, the mobile film page and the preview match in spacing, type and tags.
