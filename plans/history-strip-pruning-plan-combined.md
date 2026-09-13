# History strip — display pruning

Handoff for capping how many entries the recently-viewed strip shows. This is a display-only change: it caps what renders, not what's retained. The strip should keep behaving exactly as it does now in every other respect. It has two parts, in order — a timestamp needs to exist on history entries before there's anything reliable to prune by.

## Part 1: add a timestamp to history entries

Pruning to "the most recent 20" only works if there's a reliable signal for what's most recent. There isn't one on the entry itself today, so this lands first.

Add a `viewedAt` (ISO timestamp) field to whatever record represents a history entry, set at the moment a film lookup gets recorded.

A repeat lookup of a film already in history should update that entry's `viewedAt` rather than create a second entry for the same film. In practice this means the write path needs to check for an existing entry by film ID first: if one exists, update its timestamp in place; if not, create a new entry. This keeps history free of duplicates as a side effect of adding the timestamp, rather than as separate work later. One visible consequence worth confirming once it's in front of you: the strip will show a film moving back to the front when it's looked up again, rather than appearing a second time — that's a real behavior change to the strip, not just an internal data change, even though it falls directly out of this decision.

**Before making this change:** locate wherever a history entry currently gets created. Whatever that write path is, it needs to stamp the entry with the current time when it's written, and check for an existing entry by film ID before deciding whether to update or create.

**Existing entries without a timestamp:** anything already recorded before this change won't have `viewedAt`. Rather than backfilling, treat a missing timestamp as older than everything else when sorting — those entries naturally sort to the end and are the first to fall off once the pruning cap below is applied. No migration needed; the strip corrects itself as new lookups accumulate.

## Part 2: cap the strip to the most recent 20

Cap the strip to the most recent **20** entries, using the `viewedAt` field from Part 1. That's a reasonable default rather than a fixed requirement — happy to adjust if a different number reads better once it's in front of you, but 20 gives a few screens' worth of horizontal scroll without the strip becoming a wall.

The cap applies at render time only. Nothing changes about how long an entry is kept in whatever backs the strip today. This matters because that underlying record is worth keeping around for later — a full-history search recovery path was discussed as separate future work, and that only works if the record isn't quietly deleted just because the strip stopped showing it.

**Before making this change:** find wherever the strip currently gets its list of films and confirm where the list comes from. If it's fetched from a server or a cache with its own query, it's worth limiting the query itself to the most recent 20 by `viewedAt` rather than fetching everything and slicing client-side afterward, so the change also trims unnecessary data transfer. If it's already a simple in-memory or client-stored list, sorting by `viewedAt` and slicing at render time is enough and there's no query to touch.

### Explicitly out of scope for this pass

- No time-based expiry of the underlying stored history — only the display count is capped.
- No surfacing of pruned-out history anywhere else (autocomplete, a "full history" view) — that's the follow-on work this pruning is deliberately leaving room for, not something to build now.
