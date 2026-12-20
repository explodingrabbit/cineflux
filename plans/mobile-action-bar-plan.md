# Mobile: bottom action bar, and Back in the header while a sheet is open

Design reference: https://claude.ai/artifact/9WoJHai35rUiMmmcZvn6Kx (design canvas)

Use the **"Back in the header"** page of the canvas. The other pages ("First pass", "Ways back to the film", "Header shows the way back") are explorations that weren't chosen; ignore them. Poster images, titles and years in the frames are placeholders, and the dashed "unchanged" boxes stand for page content this plan doesn't touch.

Everything here applies at the app's one breakpoint, `max-width: 768px`. Desktop doesn't change.

## Why

On mobile, the header's Watchlist and Search buttons are icon-only pills that share the top row with the film history strip. They squeeze the strip, and their meaning depends on the icon alone. Moving them to a labelled bar at the bottom of the screen puts them within thumb reach and gives the history strip the full width.

A bottom bar raises a navigation problem. Search and Watchlist are overlays, not pages. If the bar looks like tabs (one item highlighted), opening Search from a film page looks like switching to a Search tab, and there's no tab to get back to the film. The decisions below avoid that:

1. **The bar is three buttons, not tabs.** It never shows a selected or current state, on any page.
2. **While a sheet is open, its header row says where Back goes:** "‹ Back to *Film title*" (with the film's small poster) on a film page, "‹ Back to What to watch?" on the landing page. The header is the one consistent place to leave a sheet.
3. **The history strip stays as it is at rest.** It already marks the current film; it just loses the action pills on its right.

## Current state (relevant parts)

- `FilmHeaderBar` renders `FilmHistoryStrip` plus an absolutely positioned `.actions` group of `HeaderActionButton`s: "What to watch?" (a link to `/`, shown only when the watchlist isn't empty), Watchlist (badge = unwatched count) and Search (hidden on the new-user home). It measures `.actions` into `--actions-width`, which `FilmHistoryStrip` uses for its right spacer, edge blur and scroll arrow. On mobile, `HeaderActionButton` hides its label and becomes a 36px circle.
- `WatchlistPanel` and `FilmSearchPanel` (modal variant) both use `DialogPanel`, opened through `useControlledDialog` with `showModal()`. On mobile, `DialogPanel` (size `panel`) already fills the whole viewport (`top: 0`, `height: 100dvh`) and covers the header. Its header row is the title plus an X.
- `DialogPanel` is also used by `WatchlistFiltersDialog` (size `panel`) and by `ConfirmDialog`, `ShareNameDialog` and `ShareOptionsDialog` (size `compact`, a bottom sheet on mobile).
- `WatchlistMobileFilterBar` ("Set the mood") is `position: fixed; bottom: 0` on mobile, with its own safe-area padding.
- `Footer` has `calc(88px + env(safe-area-inset-bottom))` bottom padding on mobile, to clear the Set the mood bar.
- `?search=` opens the search panel pre-filled, and closing the panel removes it with `history.replaceState`, so Back, a reload or a copied link doesn't reopen it.

## Important constraint: modal dialogs and the bar

`showModal()` puts the dialog in the top layer and makes everything outside it inert, and its `::backdrop` covers the whole viewport. So while a sheet is open, a real header button or a real bottom bar behind it **can't be tapped** and would be dimmed by the backdrop, whatever their z-index.

The frames show both the Back row and the bar while a sheet is open. Both should therefore be **drawn inside the dialog** on mobile. The dialog stays full screen, as it is today, and contains, top to bottom: the Back row (same height as the real header, so nothing jumps), the panel content, then the bar. This keeps `showModal()`'s focus trapping, inertness and Escape handling unchanged. Don't switch to non-modal `show()`.

## Changes

### 1. `MobileActionBar` component (new)

- Up to three buttons in equal columns: **What to watch?** (Phosphor `Compass`, a link to `/`), **Watchlist** (`Bookmarks`, filled when the unwatched count is above 0, with the same accent badge as `HeaderActionButton`), **Search** (`MagnifyingGlass`).
- **Show and hide buttons exactly as the header does today:** What to watch? only when the watchlist isn't empty (`watchlist.length > 0`), Search everywhere except the new-user home (`isNewUserHome`), Watchlist always. Reuse the same conditions rather than re-deriving them. A hidden button isn't rendered; the remaining buttons share the width in equal columns (`grid-template-columns: repeat(<visible count>, minmax(0, 1fr))`), so on the new-user home the bar holds Watchlist alone.
- Icon (22px) above a label (`--text-xs`, 600). Colour `--color-ink-300`. Each item at least 44px tall.
- **No selected or current state.** Not `aria-current` styling on What to watch?, not an "open" style on Watchlist or Search. Keep the semantics: What to watch? is a link (`aria-current="page"` on `/` is fine for screen readers, but nothing visual), Watchlist and Search are buttons with `aria-expanded`.
- Bar: fixed to the bottom, `display: none` above 768px. Background `hsla(from var(--color-ink-900) h s l / .94)` with the header's `backdrop-filter: blur(6px)`, `border-top: 1px solid var(--color-ink-700)`. Height 56px plus `env(safe-area-inset-bottom)`.
- Expose the height as a global custom property, e.g. `--mobile-action-bar-height: calc(56px + env(safe-area-inset-bottom, 0px))` on `:root` inside the mobile media query, and `0px` otherwise. Other rules below use it.
- The open and close logic is the same as today's header buttons (opening one panel closes the other; `captureScrollPosition` before opening Search). Move that logic out of `FilmHeaderBar` into something both the bar and the header can share, rather than duplicating it.
- Rendered once in the page (from `FilmHeaderBar` or the root layout), and again inside each sheet (section 3).

### 2. Header at rest

- Hide `.actions` on mobile. With nothing measured, `--actions-width` should resolve to 0, so the strip's right spacer, edge blur and scroll arrow sit at the true right edge. Check the fallback in `.historyStripWrapper` (`var(--actions-width, 104px)`): make sure the mobile value is 0 and not the 104px fallback.
- No other change to the strip, logo or header height (85px).

### 3. Sheets on mobile: Back row and bar inside the dialog

Add opt-in props to `DialogPanel`, used only by `WatchlistPanel` and `FilmSearchPanel`:

- `mobileBack?: { label: string; posterPath?: string | null; onBack: () => void }`. On mobile, renders a header row at the top of the dialog, the same height as the real header (85px) with the same background and bottom border. Contents: a chevron, the poster thumbnail if given (32×48, `--radius-xs`), and two lines: "BACK TO" (eyebrow style, accent) over the label (`--text-base`/600, truncated with an ellipsis). The whole row segment is one link-styled button, at least 44px tall. `onBack` closes the dialog.
- `mobileActionBar?: boolean`. On mobile, renders `MobileActionBar` as the last child of the dialog, pinned to its bottom.
- Desktop ignores both props: the panel stays a header-anchored card with its title and X.
- `WatchlistFiltersDialog` and the `compact` dialogs don't pass these props and don't change.

Label for the Back row, from the current route:

| Route | Label | Poster |
|---|---|---|
| `/film/[id]` and its `theme`/`lineage`/`people` subroutes | the film's title | the film's poster |
| `/` with a non-empty watchlist | What to watch? | none |
| anything else (new-user home, shared watchlist, terms, privacy) | none: show "‹ Back" on its own | none |

`FilmHeaderBar` already fetches the current film's data, so it can pass the title and poster down to both panels.

**Search panel (mobile):** no title row and no X; just the Back row, then the search field, then the results. Keep an accessible name for the dialog (keep the `<h2>` visually hidden, or `aria-label="Search"`). Focus still goes to the input when it opens.

**Watchlist panel (mobile):** keep the title row with "Watchlist" and the "What to watch?" text link, but hide the X. The chips, toolbar, results and footer are unchanged.

Swipe-down to close stays as it is for compact sheets. Don't add it to these panels as part of this work.

### 4. Bottom spacing

- Page content and the footer need room for the bar: add `padding-bottom: var(--mobile-action-bar-height)` on mobile to `body` (or the main layout wrapper, whichever suits the footer's `margin-top: auto` layout).
- `WatchlistMobileFilterBar`: change `bottom: 0` to `bottom: var(--mobile-action-bar-height)`, and drop its `env(safe-area-inset-bottom)` padding, since the action bar now handles the safe area. Keep it above the page content and below any open dialog.
- `Footer`: its `88px + safe-area` bottom padding was for the Set the mood bar. Recheck it once the body padding is in place. It should still clear the Set the mood bar on the landing page, without leaving a large empty gap on other pages.

### 5. Back gesture closes the sheet

Labelling the header control "Back" sets the expectation that the phone's Back gesture (or the browser's Back button) does the same thing. Today, Back leaves the page with the sheet still open, or skips past it. Build this as the last step, after sections 1–4 work.

- On mobile, opening Search or Watchlist pushes a history entry (e.g. `history.pushState({ cinefluxSheet: 'search' }, '')`), and a `popstate` listener closes the sheet.
- Switching sheets with the bar inside an open sheet (Search → Watchlist) should **replace** that entry (`replaceState`), not push another, so one Back always returns to the page underneath.
- Closing from the UI (the Back row or Escape) should call `history.back()` when the entry was pushed by us, so no stale entry is left behind. Let the `popstate` listener do the actual closing, so there's one close path.
- Tapping a result navigates to a film. Make sure that doesn't leave a "sheet open" entry behind, so Back from the new film page goes to the previous page, not to a reopened sheet. Replacing the sheet entry with the navigation (e.g. `router.replace`), or popping it first, are both fine; pick whichever is cleaner with the App Router.
- This interacts with the current `?search=` handling, which uses `replaceState` precisely so Back doesn't reopen search. A panel opened from a `?search=` link keeps the current behaviour: no pushed entry, and closing it drops the parameter with `replaceState` as now.
- If the viewport crosses 768px while a sheet is open, closing it on desktop (title and X) should still pop the entry we pushed.
- Desktop doesn't push entries.

## Out of scope

- Any desktop change.
- Changing the history strip at rest (a current-film-only header was explored and dropped).
- A history overflow menu or switcher (explored, dropped for now; Search's "Recently viewed" covers it).
- `WatchlistFiltersDialog`, the compact dialogs, and the `FilmLinks` sheet.
- Restyling the panels' contents beyond removing the Search title and the X buttons on mobile.
- Selected or active states on the bar.

## Checks before calling it done

- [ ] Mobile header: no pills on the right; the strip runs to the edge, and its arrow and edge blur aren't offset by a phantom actions width (including before hydration).
- [ ] The bar shows on every route below 768px and nowhere above it. No item ever looks selected, including on `/`.
- [ ] Bar buttons follow the old header's rules: no What to watch? with an empty watchlist, no Search on the new-user home, and the remaining buttons fill the width evenly. Adding the first film to the watchlist makes What to watch? appear without a reload; the bar copy inside an open sheet follows the same rules.
- [ ] The badge matches the header's old badge (unwatched count; hidden at 0).
- [ ] Open Search from a film page: the Back row shows the poster and title; tapping it returns to the same film at the same scroll position.
- [ ] Open Search from What to watch? ("Back to What to watch?") and from the new-user home, shared page, terms and privacy (plain "Back").
- [ ] Watchlist on mobile: Back row, title row with the "What to watch?" link, no X.
- [ ] With a sheet open, the bar inside it works: Search → Watchlist switches sheets; tapping the open sheet's own button does something sensible (closes it, or at least doesn't stack a second copy).
- [ ] Keyboard and screen reader: focus is trapped in the sheet, Escape closes it, focus returns to the button that opened it, and the dialog has an accessible name.
- [ ] Opening and closing a sheet doesn't make the header area jump in height.
- [ ] Landing page on mobile: Set the mood sits directly above the bar, never behind it, and the footer links can be scrolled clear of both.
- [ ] iPhone with a home indicator: the bar's labels clear the safe area; Set the mood doesn't double up the safe-area padding.
- [ ] Resize across 768px both ways with a sheet open: no stuck states; desktop shows the normal card with title and X.
- [ ] `?search=` links still open Search pre-filled, and Back or a reload doesn't reopen it.
- [ ] Back gesture and browser Back: close an open sheet and go no further. Closing from the Back row or Escape leaves no extra history entry (Back afterwards leaves the page as it would have without the sheet). Search → Watchlist via the bar, then Back, returns to the page in one step. Picking a search result, then Back, returns to the previous page without reopening Search.
