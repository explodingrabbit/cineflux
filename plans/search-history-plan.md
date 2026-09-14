# Search history implementation plan

## Goal

Surface films from the user's view history in the search box's autocomplete.
Previously, typing in the search box only showed results from the TMDB
autocomplete API. Now there are two labeled sections, stacked vertically:
**Previously searched** and **Search results**. Each label reads in small
all-caps, matching the existing `pathEyebrow` label style used elsewhere in
the app. Entries in **Previously searched** use the same tile layout as
**Search results** (via a shared `ResultTile` component).

This applies to both variants of `FilmSearchPanel` — the header search modal
and the inline panel on `/search` — since they share the same body markup.

"History" here means the existing recently-viewed-films trail from
[[history-strip-deferred-reorder-plan]] (`useFilmHistory`), not a separate
record of past search queries — there is no such record kept.

## Decisions

A few behaviors weren't specified in the original one-line request and were
settled explicitly rather than guessed:

- **Filtering while typing** — "Previously searched" filters down to films
  whose title case-insensitively includes the query, the same way the API
  results narrow. It isn't a static list that ignores what's typed.
- **Duplicates** — if a film appears in both the filtered history and the
  live API results, it's shown once, under "Previously searched" only. The
  API result list has it stripped out.
- **Empty sections** — a section with nothing to show renders nothing at
  all, including its label. "Search results" only ever appears once the
  field is non-empty (mirroring the pre-existing behavior of not querying
  the API for an empty string); "Previously searched" disappears if no
  history entry matches the current query.

## Ordering

`useFilmHistory`'s `history` is oldest-first (trail order, per
[[history-strip-deferred-reorder-plan]]) — that's the right order for the
strip, but backwards for a "recent" suggestions list. `FilmSearchPanel`
reverses it locally before filtering/display, so the most recently viewed
match appears first. This reversal is local to the search panel; it doesn't
change what `useFilmHistory` returns to other consumers (e.g.
`FilmHistoryStrip`).

## Implementation notes

- Added a `ResultTile` component (id, title, posterPath, releaseDate,
  onNavigate) inside `FilmSearchPanel.tsx`, used by both sections, so the
  markup for a history entry and an API result can't drift apart.
- Matching against history entries is a plain
  `title.toLowerCase().includes(query.toLowerCase())` — no fuzzy matching,
  consistent with how simple the existing API-backed search already is on
  the client side.
- Deduping is done by building a `Set` of the ids already shown under
  "Previously searched" and filtering them out of the fetched `results`
  before rendering "Search results" — the underlying API response isn't
  altered or re-fetched to backfill the removed slots, so the visible result
  count can occasionally be smaller than `RESULT_LIMIT`.
- Section labels reuse the existing small-caps eyebrow styling
  (`font-size: 0.7rem`, `letter-spacing: 0.04em`, `text-transform: uppercase`,
  `color: var(--color-muted)`) already established by `PathSection`'s
  `.pathEyebrow`, rather than inventing a new label style.

## Out of scope

- No de-duplication or exclusion of the currently-viewed film when opening
  search from a film's own page — it can appear in "Previously searched"
  like any other history entry.
- No change to `useFilmHistory` itself, or to how/when entries get added —
  this only reads from it.
