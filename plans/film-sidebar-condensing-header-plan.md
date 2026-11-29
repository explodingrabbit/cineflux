# Film page sidebar: condensing poster header, smaller type, synopsis

Design reference: https://claude.ai/artifact/Xd5hfAQzGp82c6AhVo3SHo (design canvas)

The canvas has more variants than were chosen. The ones that matter for this plan:

- **Prototype — scroll the page**: desktop behaviour, playable. Its `taglineMode` tweak should be on `hybrid` (the chosen option) and `taglineStyle` on `plain`.
- **Scroll stages**: fixed snapshots of the desktop sidebar at 0, 200, 348 and 560px of scroll.
- **Tagline options**: "Option D · tagline + 2 lines" is the chosen desktop treatment.
- **Mobile synopsis options**: "A · 2 lines, More inline" is the chosen mobile treatment.
- Ignore: the "bar with actions" variant, tagline options A/B/C, the `lede`/`italic`/`caps` tagline styles, mobile options B/C. The "Mobile — at rest/expanded" frames show the earlier tagline treatment; use them for the mobile layout only, and Mobile option A for the synopsis.

Poster images, ratings, provider tiles and suggestion content in the mockups are placeholders.

## Why

The sidebar on `app/film/[id]` is sticky and taller than the viewport, so the links at the bottom can only be reached by scrolling the whole page, and they stay out of reach for most of it. We also want to add the film's synopsis, which would make it taller still. The fix:

1. Make the sidebar scroll with the page (no longer sticky).
2. Shrink type and controls so less scrolling is needed.
3. Keep the film's identity visible: as the page scrolls, the poster shrinks into a compact bar pinned to the top of the sidebar column, and a small title/year appears beside it once it's fully condensed.
4. Add the synopsis, clamped, with a More/Less toggle.

## Desktop (> 768px)

### Sidebar no longer sticky

Remove `position: sticky` (and its `top`) from `.detailColumnInner`. Its `overflow-anchor: none` and the scroll-reset behaviour (`usePopstateAwareScrollReset`) stay. Review the comments in `layout.tsx` and `layout.module.css` that describe the sticky sidebar and update them.

### Condensing poster header

Two phases, both driven directly by scroll position (not time-based animation), so scrolling back up reverses them exactly.

**Phase 1: poster shrinks.** From the top of the page until the poster reaches its minimum size (40×60px), only the poster changes:

- The poster keeps its 2:3 ratio and stays left-aligned. Its height shrinks by exactly 1px per 1px scrolled, so the title and everything below it move up with the page at normal speed and stay attached to the bottom of the poster. Nothing should appear to jump or slide independently.
- The poster's top inset eases from the column's normal top padding to 12px, and the gap under it from its normal value to 12px, over the same distance. Its corner radius goes from 12px to 4px.
- The full-size title, year and everything else are normal page content. They do not move relative to each other, change size or morph.

**Phase 2: condensed bar.** Once the poster is at its minimum:

- The bar stays pinned at the top of the sidebar column, directly under the global header (`top: var(--film-header-height)`), at a fixed height (12px + 60px + 12px = 84px).
- The full-size title scrolls under the bar like any other content.
- A small title and year fade in to the right of the poster (left edge 12px from the poster), vertically centred against it: title 15px/700, single line with ellipsis; year 12.5px `--color-ink-500` on a line below. The fade runs over the next ~36px of scroll (roughly the time it takes the big title to disappear under the bar), with a 6px upward slide.
- The bar's bottom hairline (`--color-ink-700`) and a soft shadow fade in over the same 36px. Before that the bar has no visible edge, so in phase 1 the poster just looks like it's shrinking in place.
- The bar's background is `--color-ink-850`, the same as the column, and covers the full column width. It also needs to cover the bleed area that `.detailColumn::before` paints to the left, otherwise content scrolling under it will show at the screen edge.

**Accessibility**

- The small title is a visual duplicate: `aria-hidden="true"`. The real `<h1>` stays where it is.
- Keyboard focus moving through sidebar content must not end up hidden under the pinned bar. Use `scroll-margin-top` on the sidebar's focusable elements (or `scroll-padding-top` on the scroll container) equal to the global header height plus the 84px bar.
- The interaction is driven by scroll, so it's fine under reduced motion. Under `prefers-reduced-motion: reduce`, drop the 6px slide and keep only the opacity fade.

**Suggested approach** (Claude Code should check this against the actual layout)

- Split the poster out of the normal flow: an in-flow spacer that reserves the poster block's full height, plus a pinned layer (sticky inside `.detailColumn`) holding the poster and the small title.
- The pinned layer's height is `max(84px, fullHeight - scrolled)`, where `scrolled` is how far the page has scrolled past the point where the sidebar's top meets the bottom of the global header. Content after the spacer then lines up with the bottom of the pinned layer for free.
- Drive it with one passive scroll listener throttled by `requestAnimationFrame`, writing CSS custom properties (e.g. `--poster-progress` 0→1 and `--bar-fade` 0→1) on the column. Let CSS compute sizes and opacity from those. Avoid React state per scroll frame. CSS scroll-driven animations (`animation-timeline`) would be nicer but Safari support is still partial; only use them with a JS fallback.
- Recompute the full height on resize and when the film changes. The poster's full size depends on the column width.
- `--film-header-height` changes once the film history strip appears. Make sure the pinned `top` and the scroll offset maths read it live.

**Poster overlay controls.** The full poster has `WatchStatusControls` as an overlay. Fade them out and disable pointer events once the poster is too small to fit them (around 120px wide is a reasonable cut-off; adjust once you see it). They must not be reachable at thumbnail size.

**Edge cases**

- Very long titles: the full-size `<h1>` wraps as it does now; the small title truncates with an ellipsis.
- A short page (few suggestions) may not scroll far enough to fully condense the poster. That's acceptable; it just stops part-way.
- Navigating to another film resets scroll to 0, so the bar returns to its full state. Back/forward restores scroll mid-shrink, and the bar should match because it's computed from scroll position.

### Smaller type and controls (desktop)

| Element | Current | New |
|---|---|---|
| `.title` | 1.875rem | 1.5rem (24px) |
| `.titleYear` | 1.1rem | ~0.95rem (15px) |
| `.director` | 0.95rem | ~0.85rem (13.5px) |
| `.rating` row / `.runtime` | 0.95rem | 0.875rem |
| `.ratingValue` | 1.125rem | ~0.95rem (15px) |
| `.ratingCount` | 0.9rem | ~0.8125rem |
| Genre `Tag` | md | `size="sm"` (mood tags already are) |
| `.detailColumnInner` gap | 1rem | 0.75rem |
| Watchlist / watched buttons | default `Button` (~42px tall) | 36px tall (use or add a size variant; keep `fullWidth`) |
| FilmLinks provider `.tile` | 44px | 36px |
| FilmLinks `.groups` / `.links` padding-top | 1.25rem | 1rem |

Keep the full poster size, column width and column padding as they are now. The mockup assumes a slightly wider content area than the real column, so match the existing column rather than the mockup's pixel widths.

### Content order (unchanged apart from the new synopsis)

Poster → title + year → director → tagline → **synopsis** → runtime / rating → genres → mood tags → watchlist / watched buttons → FilmLinks.

### Tagline and synopsis (desktop: "Option D")

- **Data:** the synopsis is TMDB's `overview` on the film details response. Confirm it's carried through `fetchFilmData` / `FilmData` and add it if not. Treat an empty string as missing.
- **Tagline:** no longer italic. 12.5px (~0.78rem), regular weight, line-height 1.4, `--color-ink-500`.
- **Synopsis:** 13.5px (~0.85rem), line-height 1.5, `--color-ink-300`. Clamped with `-webkit-line-clamp`:
  - **2 lines** when the film has a tagline.
  - **3 lines** when it doesn't, so the block stays roughly the same height either way.
- **Toggle:** a text button under the synopsis, "More" / "Less", 13px/600 `--color-ink-100`, underlined with an `--color-ink-600` underline colour and a 3px offset. Use `aria-expanded`, and give it an `aria-controls` pointing at the synopsis.
- Only show the toggle when the text is actually clamped. Measure `scrollHeight > clientHeight` in the clamped state, and re-measure on resize (ResizeObserver) and when the film changes.
- Expanding drops the clamp in place. The pinned-bar maths must cope with content height changing, but since the bar only depends on the poster block above it, this should need nothing special.
- Collapse back to the clamped state when the film changes.
- No synopsis: hide the synopsis and toggle; the tagline (if any) stays.

## Mobile (≤ 768px)

No pinned bar or poster shrink. The sidebar is already static and stacked at this breakpoint; keep it that way.

### Layout

Keep the current mobile structure: poster beside the film info (title, director, rating, genres, mood tags), then the two-column watch buttons, then the FilmLinks "Links" row.

The synopsis goes **full width under the poster row**, not inside the narrow column beside the poster. This conflicts with the desktop order, where it sits inside the info column between the tagline and the rating. Suggested fix: make `.posterRow` a CSS grid with named areas that differ by breakpoint, and set `.filmInfo` to `display: contents` so its children can be placed directly. Rendering the synopsis twice and hiding one copy per breakpoint is a fallback, but avoid it if the grid approach works.

### Tagline and synopsis (mobile: "Option A")

- **Collapsed:** no tagline. The synopsis is clamped to **2 lines** at 14px / line-height 1.5, `--color-ink-300`, with **"… More" inline at the end of the second line**: the button is absolutely positioned bottom-right over the text, with the panel colour (`--color-ink-850`) behind it so it cleanly covers the clamped text. The ellipsis is `--color-ink-500` and not underlined.
- **Expanded:** tagline (same plain style as desktop) above the full synopsis, and a "Less" button below it.
- **Touch target:** "More" sits inline and is visually small. Pad its hit area to at least 44px tall without changing its look (a pseudo-element or negative margins).
- **No synopsis:** nothing shows collapsed. Expanded doesn't apply.
- **Short synopsis** (fits in 2 lines): no "More", and the tagline isn't shown. Accept this, or show the tagline in that case, whichever is simpler.
- Watch buttons on mobile: 44px tall for touch.

## Out of scope

- Watchlist / watched buttons inside the pinned bar (explored, rejected: duplicate controls, and they crowd the small title).
- An "About" row and bottom sheet for the synopsis on mobile (explored, rejected).
- A pinned or condensing header on mobile.
- Any change to the suggestions column, tabs or poster strips.
- Restyling `WatchStatusControls` itself, beyond hiding it on the shrunk poster.
- Showing the synopsis anywhere else (reason panel, watchlist, search).

## Checks before calling it done

- [ ] Scroll slowly down and up: the poster shrinks smoothly, the title stays attached under it, nothing jumps, and the small title fades in only once the poster is at 40×60.
- [ ] At full condense, sidebar content scrolls cleanly under the bar, and nothing shows through on the left (the bleed area).
- [ ] The global header growing (film history strip appearing) doesn't break the pin offset.
- [ ] Tab through the sidebar while scrolled: focused elements are never hidden under the bar.
- [ ] Film with no tagline (3-line clamp), with no synopsis, with a synopsis that fits without clamping (no More), and with a very long title.
- [ ] Film with no watch providers, and a film whose suggestions column is short.
- [ ] Navigate to another film: scroll resets, the bar is full size, and the synopsis is collapsed. Back/forward restores the scroll position with the bar matching.
- [ ] Resize across 768px both ways: no stuck states, and the mobile layout matches the Mobile frames plus option A.
- [ ] Mobile: "More" is easy to tap and expands to tagline + full synopsis + "Less".
- [ ] Reduced motion: the small title fades without sliding.
