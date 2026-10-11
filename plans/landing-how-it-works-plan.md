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
- Captured with the same throwaway Playwright setup used to check the search work: headless Chromium in the job's scratch folder, nothing added to the repo.
- Each is an element-screenshot `clip` at `deviceScaleFactor: 2`, so there's no separate cropping step. It's taken from the **phone layout at 432px**: a 416×180 CSS px crop, saved as an 832×360 PNG in `components/how-it-works/`, next to `HowItWorks`, which imports them. They first went in `public/how-it-works/`; static imports give `next/image` their real size (so nothing is hard-coded), content-hashed URLs (so a re-capture can't be served stale), and a build error if one goes missing. `vitest.config.mts` has a small plugin that mirrors Next's `{ src, width, height }` import shape under test. `next/image` serves them as WebP or AVIF. Phone layouts are dense enough that a ~400px crop still reads once it's scaled to a ~324px frame. The desktop mood toggles, for example, need about 800px to show two pairs.
- **The three captures:**
  - **`search.png`:** the landing search, focused, with "stalker" typed, showing "Search results" and *Stalker 1979* first. "stal" puts *Steel (1940)* first.
  - **`paths.png`** (replaced the first `people.png`, which showed the tab pill and a director's name but none of the connected films): Stalker's `/film/1398/theme`, the "Plot · *Threshold journeys* · 4 films" path, its full explanation, then the posters and titles of *Solaris*, *The Sacrifice* and *Annihilation*. It's 416×447 CSS px (832×894), captured with the pointer-only scroll arrows and Next's dev badge hidden. `HowItWorks` crops it at 640 image px, so it stops partway down the posters, and its frame is taller than the other two: about 250px in the sidebar.
  - **`mood.png`:** the phone filter sheet's "Mood" toggles, with *Slow burn* and *Bleak* selected. The watchlist behind it was seeded with 10 bleak, slow-burn films (Stalker, Solaris, Come and See, The Road, …), with their real tones backfilled through `/api/film/[id]/tone`.
- **Height:** the important UI sits in the top 100 CSS px or so, and the rest is there for the fade to cover.
- Assets only, with no code.

### 3. Generic `CroppedImage` component
- `components/CroppedImage.tsx` + `.module.css`. Props:
  - `src`: a statically imported image (`StaticImageData`), which carries its own intrinsic size
  - `alt`
  - an optional **`cropHeight`**, in the image's own pixels; the default is the whole image
  - optional `sizes` and `className`
- **The frame:** a `--color-ink-700` border, `--radius-md`, and `overflow: hidden`.
- **The viewport inside it:** takes the crop's aspect ratio (`width / cropHeight`), with the image at `width: 100%; height: auto`, pinned to the top. Because the crop has a fixed aspect ratio, **the same part of the image shows at every frame width**, and the frame's height grows with its width.
  - The plan first had a fixed 100px `visibleHeight`. Checked at 302, 324 and 440px wide, that showed a different amount of each screenshot at each width, and at 440px it cut off the mood toggles' labels.
- **The fade:** a `mask-image` gradient (solid black until `100% - 2rem`, then transparent). It sits on the inner viewport, not the frame, so the frame's bottom border isn't faded along with the image.
- Content-agnostic. Tests:
  - it renders the image with its alt text
  - it frames the whole image by default, or the `cropHeight` aspect ratio when one is given

### 4. Generic `StepList` component
- `components/StepList.tsx` + `.module.css`. Takes `steps: { icon: ReactNode; title: string; body: string; media?: ReactNode }[]`.
- Renders an `<ol>`, and each `<li>` has:
  - the icon tile and its connector line (none after the last step)
  - the "Step n" eyebrow (`composes: eyebrowLabel from global`)
  - the title and body, then the `media` slot
- It has no knowledge of the landing page. Test: the steps render in order, numbered, with their media.

### 5. `HowItWorks` section, stacked under the row
- `components/HowItWorks.tsx`: a `<section aria-labelledby>` with the `h2`, then a `StepList` whose `media` are `CroppedImage`s, each with a `cropHeight` tuned so its key UI clears the fade (search 330 and mood 250 of 360; paths 640 of 894). The alt text describes what each crop shows, as in the table above.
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

## Decisions
- **Settled:** screenshots scale to their frame's width. If the text reads too small, re-capture narrower.
