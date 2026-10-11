# Landing page "Or start with a popular film" row — plan

Source: design canvas "Cineflux Landing: How It Works" (https://claude.ai/artifact/TiuvgSjd8LhcVAsMkkdrU9). **C3: Poster row instead of list** shows the row under a centred search, matching today's centred page. **D2** (desktop, tablet and phone) shows it in the left-aligned layout from `plans/landing-how-it-works-plan.md`.

All steps go on a single branch, `landing-popular-row`, with one commit per numbered item. Each commit leaves the app in a shippable state.

## What the designs show

- Below the search field (22px gap in C3, 36px in D2): an eyebrow label, **"Or start with a popular film"**, then a row of 5 poster tiles that link to each film. They're centred in C3 and left-aligned in D2.
- The tiles are posters only, with no visible title or year.

**Where the build departs from the designs:** both designs use small tiles (64×96 in D2, 56×84 in C3), which are too small. The posters will be **at least as big as the `FilmGridCard` posters**. That's about 184px-wide cards (roughly 165px posters) on desktop and tablet, and `45vw` cards on phones, the size of the grid's two-column layout. Five tiles that size don't fit under an 800px search, and only two fit on a phone. So the row becomes a **horizontal scrolling strip** instead (`HorizontalScrollRow`, as in the film page's path strips). It shows more films, and some are off-screen at every width.

The build uses the app's own tokens (`eyebrowLabel`, `--radius-sm`, and so on), not the canvas's fonts and colours.

## Today

- `FilmSearchPanel` already fetches popular films (`/api/film/popular` → TMDB `/3/movie/popular`, region AU) through SWR, under the key `'popular-films'`. It only fetches while the field is empty and the visitor has fewer than 3 recently viewed films. The results fill out the overlay list under the heading "Popular films".
- `PosterCard` is the shared clickable-poster shell: the link covers the whole card, and hover and keyboard focus draw a `--color-ink-800` frame. `FilmGridCard` and `PathFilmCard` are both built on it.

## Steps

### 1. Extract a `usePopularFilms` hook
- `lib/hooks/usePopularFilms.ts` takes `(enabled: boolean)` and returns `{ films, isLoading, error }`. It holds the fetcher that's in `FilmSearchPanel` today, and the `'popular-films'` SWR key and options, unchanged.
- `FilmSearchPanel` calls `usePopularFilms(showPopular)` instead of its own `useSWR`. Behaviour doesn't change, and the existing `FilmSearchPanel` tests pass as they are.
- Because the key is shared, the new row and the search overlay share one cached request. Focusing the search won't fetch again.

### 2. `PopularFilmsRow` component
- `components/PopularFilmsRow.tsx` + `.module.css`. It calls `usePopularFilms(true)` and keeps the first **10 films that have a `poster_path`**. A placeholder poster would look broken in a row of real posters.
- Markup:
  - a `<section aria-labelledby>` holding the eyebrow (`composes: eyebrowLabel from global`)
  - a `HorizontalScrollRow` wrapping a `<ul>` of `PosterCard`s, each with `href={buildFilmPath(id, title)}`, `title`, `posterPath`, `posterSizes` and `priority` (the row is above the fold)
  - **poster only:** no `children`, so unlike `FilmGridCard` there's no title, year or tags under the poster. The year is left out of the link label too. `PosterCard` already uses the title, unseen, as the poster's alt text and the link's `aria-label`, so screen readers still get each film's name.
- Sizing, matched to `FilmGrid`/`FilmGridCard` so the posters are never smaller than the grid's:
  - **Cards:** `flex: 0 0 184px`. That's the grid's card width inside the 1200px `.main` (6 columns, 20px gaps), so the posters come out at about 165px wide. Below 640px, cards are `45vw`, the size of the grid's two-column layout.
  - **Strip:** a flex row with `gap: 1rem`, `overflow-x: auto`, the scrollbar hidden, and the same edge-fade mask and `data-at-start`/`data-at-end` toggles as `PathSection`'s `.pathFilmsStrip`. Desktop gets `HorizontalScrollRow`'s arrows; touch devices swipe.
  - **Width:** matches the search's `max-width: 800px` and is centred under it. The strip is pulled out by a `PosterCard`'s padding and border (`calc((0.5rem + 1px) * -1)` inline margins), so the posters line up with the search field's edges and only their hover frames overhang. That's about 4 cards on desktop, plus the edge of a fifth as a scroll hint, and 2 plus a peek on a phone.
  - `PosterCard`'s hover/focus frame is the "this is pressable" cue.
  - The how-it-works plan's left-align step (its step 5) should left-align this row too. That plan needs a one-line note added saying so.
- `PosterCard` always requests TMDB's `w342` source. Pass `posterSizes="(max-width: 640px) 45vw, 184px"` (the grid's breakpoints, fixed at the card width above 640px) so `next/image` picks a source the right size. Only the first 4 cards get `priority`, since the rest start off-screen.
- **While loading:** four `aria-hidden` placeholder cards at the same size (a `--color-ink-800` fill and `--radius-sm`), so the page doesn't shift when the posters arrive.
- **On error, or with no usable films:** it renders nothing.
- Tests, `components/PopularFilmsRow.test.tsx` (with `fetch` mocked):
  - the label shows, with up to 10 links named by title (no year) and with the right hrefs
  - no visible title or year text renders
  - posterless films are skipped
  - only placeholders (no links) show while loading
  - nothing renders on error

### 3. Show the row under the search on `NewUserHome`
- `NewUserHome` renders `<PopularFilmsRow className={styles.popularRow} />` after `<FilmSearchPanel variant="inline" />`. Its new `NewUserHome.module.css` sets 1.5rem of `margin-top`, so the row itself stays layout-agnostic: it only sets `margin-inline: auto`.
- When the search overlay opens it covers the row. The overlay is at `z-index: 5`, and the row's positioned pieces are lower: tiles have none, `ScrollArrowButton` is 2. Check this by eye.
- Check by eye at 1360, 768 and 390, at rest and with the search open. Also check in the network panel that focusing the search doesn't make a second `/api/film/popular` request.

## Open questions
1. **Should popular films stay in the search overlay?** C3 is titled "Poster row *instead of* list", which suggests the row replaces them. But for a brand-new visitor with no recently viewed films, removing them leaves nothing to show on focus until they type. **Recommendation:** keep them for now. The overlay covers the row whenever it's open, so the two are never on screen together. Revisit after seeing it live.
