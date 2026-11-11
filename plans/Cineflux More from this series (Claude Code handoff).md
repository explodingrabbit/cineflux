# Cineflux: More from this series (Claude Code handoff)

Nov 10, 2026 · @Ben

## Goal and context

Add a "More from this series" group to the top of the Lineage tab on the film detail page. It lists the other films in the same TMDB collection (the film's series or franchise) in release order.

The Lineage tab today shows AI-generated groups (direct source, direct influence, cinematic lineage, potential influence), fetched lazily when the tab opens. The series group is different in kind: it is a factual lookup, so it comes from TMDB, not the AI. It is fetched from the same API endpoint as the lineage call and runs in parallel with it.

Stack for reference: Next.js 15 App Router, React, TypeScript, AWS Amplify (ap-southeast-2), DynamoDB caches, TMDB, OpenAI. Desktop-first; mobile is deprioritized but must not break.

## Decisions already made

These are settled; implement them, don't reopen them.

- **Placement and name.** A group labelled "More from this series" at the top of the Lineage tab. It is not a lineage category: do not add a lineage relationship type for it. Lineage display categories are derived from relationship\_type, direction and confidence, and series membership is none of those.
- **Source is TMDB, not AI.** The factual-versus-interpretive split is load-bearing in this codebase: filmography and credits come from TMDB because hallucination risk is too high; thematic and lineage use AI. Series membership is factual.
- **Same endpoint, parallel lookups.** The series lookup runs in the same API endpoint as the lineage AI call, started at the same time, so the tab needs one round trip. Use Promise.allSettled (or equivalent) so a failure in either side doesn't take down the other.
- **Latency consequence, accepted for v1.** Because it is one response, the series group appears when the whole response returns. Total latency is the slower of the two lookups, not their sum, but the series group does not render ahead of the AI groups. Splitting or streaming the response is out of scope.
- **Release order, no prequel/sequel labels.** TMDB gives release order, not in-universe chronology, so the group is just the other films in the series sorted by release date ascending. Films with no release date go last.
- **Tiles carry everything.** No "Why this film" reason panel and no TMDB metadata preview on these tiles (the metadata preview is undecided, so assume it does not ship). Each tile shows the poster plus the title and release year, always visible beneath it, not on hover.
- **Current film excluded.** The film being viewed is not listed in its own series group.
- **Hidden when empty.** If the film has no collection, or the collection has no other films, the group is absent: no placeholder, no empty state.
- **Dedupe against the AI groups.** Any film in the series group is removed from the AI lineage groups so it never appears twice in the tab. Do this when assembling the response, not before the AI result is cached.
- **Reuse the existing poster tile.** Added-to-watchlist and watched states, and click-through to the film page, behave exactly as on the other suggestion posters. Build no new states.
- **Caching follows the TMDB rules.** Cache the series result by collection ID with the 30-day TTL used for TMDB data (terms compliance), so every film in a series reuses it. This mirrors how director filmographies are cached by person ID.

## Assumptions to verify first

This plan was written without access to the live codebase. Check each of these before writing code, and tell Ben where reality differs rather than adapting silently.

1. **The lineage endpoint.** Find the route that the Lineage tab calls when it opens, and confirm it takes a film ID and returns the grouped lineage result in one JSON response. This is where the series lookup goes.
2. **Where the film's collection comes from.** TMDB's movie details response includes belongs\_to\_collection (an ID, name and poster), and the collection endpoint returns the member films in a parts array with release dates. Check whether the existing film-details fetch already returns the collection ID. If the endpoint only receives a film ID, the first hop is the film details call (possibly already cached), then the collection call. Both hops run alongside the AI call.
3. **The TMDB client and its cache.** Find the existing TMDB wrapper and the 30-day-TTL cache (FilmDetailsCache). Find how the director filmography cache is keyed by person ID and follow that pattern for the collection ID, whether that is a key prefix in the same table or a separate table.
4. **How AI suggestions are identified.** Confirm each SuggestionFilm carries a TMDB ID that can be compared with the series members for dedupe. If suggestions are matched by title and year, say so.
5. **The AI cache boundary.** The AI lineage result lives in FilmPathsCache (no TTL, invalidated by PROMPT\_VERSION and FILM\_LINEAGE\_CACHE\_VERSION). Series data must never be written into that cache, both because TMDB data needs the TTL and because it would be stale when the collection changes.
6. **Empty-group handling.** If dedupe empties an AI group, check whether the UI already hides empty groups.
7. **The existing poster tile.** Find the shared suggestion poster component and how it handles a missing poster image, so series tiles inherit the same fallback.

## Implementation plan

Work in this order. Names are illustrative; follow the codebase's own conventions.

1. **Series lookup function (server).** Given a film ID, resolve its collection ID, fetch the collection from TMDB, and return the member films mapped to the same film shape the suggestion tiles already use (TMDB ID, title, release year, poster path). Return nothing when the film has no collection. Cache the whole collection by collection ID with the 30-day TTL. Exclude the current film and sort after reading from the cache, because one cache entry serves every film in the series. Sort by release date ascending, undated films last.
2. **Endpoint: run both lookups together.** In the lineage endpoint, start the AI lineage call and the series lookup at the same time and wait for both with allSettled. A series failure is logged and the series group is omitted; it never fails the request. An AI failure behaves exactly as it does today. The AI call must stay lazy, firing only when the Lineage tab opens, as now.
3. **Dedupe at assembly.** After the AI result is in hand (fresh or from FilmPathsCache), remove from each lineage group any film whose TMDB ID is in the series result. Do this on the way out. Never write the deduped result back to FilmPathsCache.
4. **Response shape.** Add the series group as its own optional field in the response, beside the lineage groups and not inside the record keyed by lineage relationship. It carries the collection name and the ordered films. The existing lineage group schema does not change, so no FILM\_LINEAGE\_CACHE\_VERSION bump and no AI cache invalidation. The planned AI group titles work is independent; don't combine the two.
5. **Client types and data hook.** Update the shared response type and the hook the Lineage tab uses so the series field is read through.
6. **UI.** Add the group at the top of the Lineage tab, above the AI groups. Reuse the existing group layout and the shared suggestion poster tile. The eyebrow reads "More from this series", stacked above any title rather than condensed onto one line. Under each poster, show the title and release year, always visible. No reason panel, no hover-only content. If the group is absent from the response, render nothing.
7. **Logging.** Add the series lookup's duration and whether it was a cache hit to the existing film-suggestions log lines, so it shows in the same CloudWatch Logs Insights filter. There is no AI cost to track for this part.

## Out of scope

- A reason panel or TMDB metadata preview on series tiles.
- Prequel, sequel, spin-off or remake labels, and in-universe chronology.
- Remakes and reboots. TMDB doesn't model them; Wikidata could later, but not in this change.
- Showing the current film in its own series for orientation.
- Splitting the endpoint or streaming the response so the series group renders ahead of the AI groups.
- Any change to the AI prompt, the lineage taxonomy, the lineage cache versions, or the By theme and By people tabs.
- A persistent cross-film graph.

## Verification

Check each case on the running app and in the logs.

- A film in a multi-film collection: the group appears first, in release order, without the current film, and each tile shows its title and year.
- A film in no collection: no group, no gap, no error.
- A collection with only the current film in it: group hidden.
- A film where the AI also suggests a sibling film: that film shows only in the series group.
- Second and later opens of the same series from different films in it: the series result comes from the cache (visible in the logs) and the current film is excluded each time.
- TMDB failure on the series side (simulate it): the lineage groups still render and the failure is logged.
- A long series (a collection with 15 or more films): the layout holds up on a desktop viewport and doesn't break on a narrow one.
- Watchlist and watched states on series tiles match the other suggestion posters.
- The golden-pairs benchmark (scripts/benchmark-suggestions.ts) still runs and its results are unchanged, since the AI path is untouched.

## Open questions to flag, not guess

Build the default and tell Ben what you chose; don't invent anything beyond it.

- **Long series.** Some collections run past 20 films. Default: use whatever the existing group layout does with many posters, with no hard cap on the data. If a long series looks bad, flag it and propose a cap or a scroll treatment.
- **Group title.** Default: eyebrow only, no title. If the existing groups pair an eyebrow with a title, the collection name could serve as the title, but that is Ben's call.
- **Missing posters or release dates.** Default: inherit the existing tile fallback for a missing poster, and show no year when the date is missing. Flag it if the existing tile has no fallback.
- **Odd collections.** TMDB collections occasionally include spin-offs or loosely related films. Show them as TMDB returns them; don't filter.
