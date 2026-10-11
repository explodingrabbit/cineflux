# Landing page: left-aligned hero and a "How it works" sidebar — plan

Source: design canvas "Cineflux Landing: How It Works" (https://claude.ai/artifact/TiuvgSjd8LhcVAsMkkdrU9), artboards **D2: Sidebar, poster row** (1360), **D2 tablet (768)** and **D2 phone (390)**.

All steps go on a single branch, `landing-how-it-works`, with one commit per numbered item. Each commit leaves the app in a shippable state.

## Where things stand

Already on `main`, from `plans/landing-search-overlay-plan.md` and `plans/landing-popular-row-plan.md`:
- `NewUserHome` renders `PageHeading` (centred, left-aligned only below 768px), then the inline `FilmSearchPanel`, then `PopularFilmsRow`.
- The search and the row each have `max-width: 800px` and are centred.
- The search's list floats over the page (`z-index: 5`) and only opens while the field has focus.

## What D2 shows

- **Desktop (above 1024px):** two columns inside the 1200px `.main`.
  - **Left, the "hero":** the heading, the search and the popular row, all left-aligned.
  - **Right:** an `<aside>` (max 420px, a 1px `--color-ink-700` rule on its left, 40px left padding, 40px gap from the hero) holding "How it works".
- **Tablet and phone:** one left-aligned column, max 600px and centred on the page. "How it works" follows the popular row, after a hairline rule and 32px of padding.
- **The section:** an `h2` "How it works", then an `<ol>` of three steps. Each step has:
  - a 40×40 icon tile (`--color-ink-800` fill, accent icon) with a 1px connector line down to the next tile; the last step has no line
  - a "Step n" eyebrow, a 17px semibold title, and a 14px `--color-ink-300` body
  - a **cropped UI image**: a 100px-tall frame with a 1px `--color-ink-700` border and `--radius-md`, the image pinned to its top and faded out at the bottom

| # | Icon (Phosphor) | Title | Body | Image shows |
|---|---|---|---|---|
| 1 | `MagnifyingGlassIcon` | Start with a film you love | Search for any film to begin. | The landing search with a query typed and the right film as the first result |
| 2 | `GitForkIcon` | Follow the thread | See what connects to it: shared themes, influences, and the people behind it. | A film page's tabs with **by people** selected, the director, and the start of their films |
| 3 | `SlidersHorizontalIcon` | Pick by mood | Save films to your watchlist, then filter by how you feel like watching tonight. | The watchlist's "Set the mood" toggles with *slow burn* and *bleak* selected, above the first posters |

The build uses the app's own tokens (`--color-accent`, `--radius-md`, `eyebrowLabel`, and so on), not the canvas's fonts and gold accent.

## Steps

### 1. Left-align the hero
- `PageHeading` gets `align?: 'center' | 'start'`, defaulting to `'center'` so `ReturningUserHome` doesn't change.
- `NewUserHome` wraps its three pieces in a `.hero` column: `max-width: 800px`, centred on the page, with its content left-aligned. It passes `align="start"` to `PageHeading`.
- The search and the row are already 800px wide, so all three line up on the hero's left edge. Their own `margin-inline: auto` becomes a no-op inside the column, so they don't need changing.
- Move `.popularRow`'s spacing into the new layout CSS.
- Check by eye at 1360, 768 and 390. With the search open, the overlay should still line up with the field and cover the row.

### 2. Add the three cropped screenshots
- I'll capture them with the same throwaway Playwright setup used to check the search work: headless Chromium in the job's scratch folder, nothing added to the repo.
- Use `deviceScaleFactor: 2` and an element screenshot `clip`, so there's no separate cropping step.
- Save PNGs to `public/how-it-works/`: `search.png`, `people.png`, `mood.png`. `next/image` serves them as WebP or AVIF anyway.
- **Width:** capture the UI laid out about **400 CSS px** wide (800px images). That's close to the frame widths it will be shown at: about 324px in the desktop sidebar, up to 440px on tablet, about 302px on phone. It's scaled to the frame's width, so UI text renders at roughly 0.75–1.1× (see open question 1).
- **Height:** the important UI sits in the top 100 CSS px, with about 60px more below it for the fade to cover.
- **The three captures:**
  - **search:** the landing search, focused, with a query whose first result is a recognisable film. "stal" puts *Steel (1940)* first, so try "stalker".
  - **people:** a film page's people tab, e.g. `/film/1398-stalker/people`: the tab strip, the director heading, and the first posters.
  - **mood:** `ReturningUserHome`'s mood bar, which needs a watchlist of more than `SMALL_WATCHLIST_MAX_FILMS` (5) films that have tone data. See open question 2.
- Assets only, with no code.

### 3. Generic `CroppedImage` component
- `components/CroppedImage.tsx` + `.module.css`. Props: `src`, `alt`, `width`, `height` (intrinsic size, for `next/image`), and an optional `visibleHeight` (default 100px).
- A frame with `overflow: hidden`, a fixed height, a `--color-ink-700` border and `--radius-md`. The image is `width: 100%; height: auto`, pinned to the top. The bottom fade uses the `mask-image` gradient that `FilmSearchPanel`'s `.results` uses.
- Content-agnostic. Small test: it renders the image with its alt text.

### 4. Generic `StepList` component
- `components/StepList.tsx` + `.module.css`. Takes `steps: { icon: ReactNode; title: string; body: string; media?: ReactNode }[]`.
- Renders an `<ol>`, and each `<li>` has:
  - the icon tile and its connector line (none after the last step)
  - the "Step n" eyebrow (`composes: eyebrowLabel from global`)
  - the title and body, then the `media` slot
- It has no knowledge of the landing page. Test: the steps render in order, numbered, with their media.

### 5. `HowItWorks` section, stacked under the row
- `components/HowItWorks.tsx`: a `<section aria-labelledby>` with the `h2`, then a `StepList` whose `media` are `CroppedImage`s. The alt text describes what each crop shows, as in the table above.
- Icons are the non-deprecated Phosphor `*Icon` exports.
- `NewUserHome` renders it last in the `.hero` column, with a top rule and padding (32px). That's already the D2 tablet and phone layout, at every width.
- Test: `components/HowItWorks.test.tsx` checks the heading, the three titles in order, and the image alt text.

### 6. Move "How it works" into a sidebar on desktop
- `NewUserHome` becomes a grid above 1024px: `minmax(0, 1fr) minmax(320px, 420px)`, with a 40px gap, inside `.main`'s 1200px.
  - The hero fills the first column.
  - `HowItWorks` sits in an `<aside>` in the second, with a 1px `--color-ink-700` left rule and 40px left padding. The stacked layout's top rule is dropped.
- At 1024px and below (an existing breakpoint), it stays the single stacked column from step 5, narrowed to `max-width: 600px` as in the D2 tablet board.
- `HowItWorks` stays unaware of its layout; `NewUserHome` owns the rule and spacing.
- Knock-on checks at 1360:
  - the hero column is about 740px wide, so the search fills it, and the popular row shows about 3½ posters and scrolls
  - the search overlay still covers the row and doesn't run under the aside
  - nothing scrolls the page sideways at 768 or 390

## Not in scope
- The larger hero search field (step 5 of the search plan, optional) and D2's 60px heading in a display font.

## Open questions
1. **How the screenshots scale.** The plan scales each one to its frame's width, so the UI text in it is about 0.75× on phone and in the sidebar. The alternative is to show it at natural size, pinned top-left, and crop the right edge too. That keeps text sharper but cuts off things like the third tab. **Recommendation:** scale to width, and re-capture narrower if it reads too small.
2. **The mood screenshot needs a watchlist.** My headless browser starts empty. Seeding it with films' local watchlist entries works offline, but missing tone data is backfilled on load, which may call the tone API for those films. **Options:** I seed films that already have cached tones, or you capture `mood.png` from your own browser and I crop it.
