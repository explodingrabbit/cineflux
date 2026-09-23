# Watchlist — minimum implementation

Handoff for the first slice of watchlist functionality in Cineflux, based on wireframe **1a** (header icon + dropdown panel) from the design exploration. This is deliberately the smallest useful version — enough to prove the concept end to end, nothing more.

## Scope

Build exactly these four things:

1. A button in the film detail sidebar (left column) that adds the current film to the watchlist.
2. A button in the top-right of the header, next to the search trigger, that opens a popup panel underneath it listing the watchlist — same anchored-panel pattern the search box already uses, not a new overlay system.
3. The watchlist is persisted in `localStorage` only. No backend, no DynamoDB table yet.
4. Clicking a film in the popup list navigates to that film's page. That's the only interaction the list needs to support beyond removal.

### Explicitly out of scope for this pass

Called out here so nothing creeps in while building:

- No watched/unwatched state or toggle — every entry is just "on the list."
- No mood or availability filtering on the list.
- No "see all" page, pagination, or sorting — the popup shows the whole list, scrollable if it gets long.
- No promotion-from-history, no interaction with the existing recently-viewed strip at all.
- No server-side persistence — this is intentionally a throwaway-if-needed local store while the concept gets validated. Migrating to a real backend is a separate, later piece of work.
- No toast notifications or animation beyond the button's own state changing.

## Data model

Store a small snapshot per film rather than just an ID, so the popup can render the list instantly without re-fetching each film from TMDB or the existing caches on every open:

```ts
// lib/watchlist.ts

type WatchlistEntry = {
  filmId: string;      // matches the id already used on SuggestionFilm / film detail routes
  title: string;
  year: number;
  posterPath: string | null;
  addedAt: string;      // ISO timestamp
};
```

localStorage key: `cineflux:watchlist`, value is `WatchlistEntry[]` as JSON.

This snapshot approach is a deliberate simplification for the localStorage phase. Once this moves to persistent storage, it may make more sense to store IDs only and resolve display data through the same resolution path suggestions already use — but that's a decision for that later piece of work, not this one.

## Storage utility

A small client-only module, `lib/watchlist.ts`, exposing:

- `getWatchlist(): WatchlistEntry[]`
- `addToWatchlist(entry: WatchlistEntry): void`
- `removeFromWatchlist(filmId: string): void`
- `isInWatchlist(filmId: string): boolean`

Because the sidebar button and the header badge/panel both need to reflect the same state and neither is a descendant of the other, plain `localStorage` reads on mount won't keep them in sync when one of them changes the list. Back this with a `useWatchlist()` hook built on `useSyncExternalStore`, with a module-level subscriber set that all writes notify. This keeps both UI locations reactive to the same source of truth without introducing a global state library for one small feature.

Note the SSR boundary: `localStorage` isn't available during server render, so `getServerSnapshot` should return an empty array. Expect the badge and button to render in their "empty" state on first paint and correct themselves once the client hydrates — don't try to avoid this with a loading spinner or similar, it isn't worth it for this feature.

## Sidebar button (film detail page)

Sits where wireframe 1a shows it — a bordered pill button below the poster and metadata, above the existing "Forget this film" button. Single toggle:

- Not on the list → "★ Add to watchlist"
- On the list → visually filled/active state, click removes

Reads current state via `isInWatchlist(film.id)` on the film currently being viewed.

## Header button + popup panel

New component in the header, positioned immediately before the existing search trigger (matching wireframe 1a's icon cluster). A circular icon button showing a star, with a small numeric badge for the current count — badge hidden or the icon shown dimmed when the list is empty, so it doesn't read as broken before anyone's added anything.

Clicking it opens a panel anchored below the button. Check how the existing search panel is implemented (whatever popover/dialog primitive backs that) and reuse it here rather than building a second overlay pattern — the two should behave identically in terms of dismissal, positioning, and keyboard handling.

Panel content, per entry: poster thumbnail, title, year, a small × to remove. Empty state: a short message when there's nothing on the list yet, rather than an empty box.

## Navigation

Clicking anywhere on an entry row (other than the × ) navigates to that film's detail route, using whatever navigation the recently-viewed strip or search results already use for the same purpose — no new routing logic needed here.
