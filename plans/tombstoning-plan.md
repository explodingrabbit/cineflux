# Cineflux: watchlist tombstoning (Claude Code handoff)

## Goal

When a user removes a film from their watchlist, that removal must survive syncing between devices. Today, sync-on-sign-in merges the local and DynamoDB watchlists as a union by `filmId`, so a film removed on one device comes back from any other device that still holds it. Fix this by recording removals as tombstones and making the merge respect them.

This document is standalone. You have codebase access; I don't, so Step 0 is discovery. Where this plan names a file, field or table, treat it as my best understanding and confirm it against the code. If reality differs materially from what is described here, say so and adapt rather than forcing the plan.

## Context you need

- Stack: Next.js 15 App Router, React, TypeScript, AWS Amplify (SSR), DynamoDB, Cognito (Google Sign-In only).
- Watchlist persists in localStorage for everyone. Signed-in users also sync to the DynamoDB table `cineflux-Watchlists`, keyed by the Cognito `sub` claim.
- Current merge on sign-in: union of local and remote entries by `filmId`; on a conflict for the same film, the earliest `addedAt` wins. That rule is deliberate (it reflects the user's original curation intent) and must be preserved for live-vs-live conflicts.
- Entries carry a `watched` flag toggled by the user, and mood scores (AI-generated, -2 to +2 per axis). Every film added to the watchlist is mood-scored.
- Product constraint: no network-effect features. Desktop-first; mobile is deprioritised.
- Copy convention: plain user-facing language, no internal jargon in the UI.

## Design

### Data model

Each film has one record per user, identified by `filmId`. Add one optional field:

- `removedAt?: number` (epoch ms): the time the user last removed this film.

A record is **live** if it has `addedAt` and either no `removedAt` or `addedAt > removedAt`. Otherwise it is a **tombstone** (removed). Keep the record in both cases; do not delete it. Existing records have no `removedAt` and are valid as live, so no migration or storage key bump is needed. If the code does need a version bump for some other reason, say so.

### Actions

- **Remove:** set `removedAt = now`. Leave `addedAt` as is. The record is now a tombstone, because `removedAt >= addedAt`.
- **Add (including re-add after removal):** set `addedAt = now` and `watched = false`. Keep any existing `removedAt`. Because `now > removedAt`, the record is live again. Reuse existing mood scores if present; don't re-score.
- **Mark watched / unwatched:** unchanged. Only meaningful on live records.

### Merge rule (per `filmId`, across any number of sources)

Given the records for one `filmId` from all sources (local, remote):

1. `T = max(removedAt)` across all records that have one.
2. Candidates = records whose `addedAt > T` (or all records, if no `T`).
3. If there are candidates: the result is live, with
   - `addedAt` = earliest `addedAt` among candidates (existing rule, now applied only between live records),
   - `watched` = true if any candidate is watched (watched wins across devices),
   - other fields (mood scores etc.) taken from the candidate chosen for `addedAt`, falling back to any candidate that has them.
4. If there are no candidates: the result is a tombstone (`removedAt = T`).
5. In both cases the result keeps `removedAt = T`.

Why the order matters: tombstones must discard stale live records before the earliest-`addedAt` rule runs. Otherwise device B (stale live entry, `addedAt` T1) would beat device A's re-add (T3) on earliest-wins, and the later tombstone (T2) would then wipe the film even though the user re-added it afterwards. Applying the tombstone first and keeping `removedAt` on live results means stale copies cannot resurrect the film later.

This formulation is commutative, associative and idempotent, so it doesn't matter which device syncs first or how many times. That property is the main thing to test.

Ties: if `addedAt === removedAt`, removal wins (`>` is strict).

### Tombstones are kept

No TTL, no compaction. A device that has been offline for months must still be unable to resurrect old films, and tombstones are tiny (a `filmId` and a timestamp). Check the item size against DynamoDB's 400 KB item limit if the whole watchlist is stored as a single item per user; at realistic sizes this should not matter, but note the result.

## Implementation steps

### Step 0: Discover (read-only; report briefly before changing anything)

Find and note:
- The watchlist data type, and where it is persisted locally (hook/store, localStorage key).
- How the DynamoDB table is shaped: one item per user holding a list, or one item per `(sub, filmId)`? This affects how tombstones are stored and how writes are made safe (Step 4).
- The sign-in sync code (the existing union merge) and any code that writes to DynamoDB on later changes (add, watched toggle).
- Every consumer that reads the watchlist: the header button and its count, the popup panel, the sidebar add/remove button state on the film page, the "What to watch" landing page and its filters, mood filter counts, and any logic that hides tone filters with zero results or applies a "too few films" threshold.
- How the existing add/remove UI reaches the store, and what removal does today (most likely it deletes the entry outright). That behaviour is what this work replaces. User-facing add/remove controls already exist, so no new UI is needed.

### Step 1: Types and a pure merge function

- Add `removedAt?: number` to the watchlist entry type.
- Add helper `isLive(entry)` implementing the live definition above.
- Write the merge rule as a pure function in its own module, for example `mergeWatchlistEntries(entries: WatchlistEntry[]): WatchlistEntry` for one `filmId`, plus a wrapper that merges two whole watchlists by `filmId`. No I/O, no clock access inside it.

### Step 2: Unit tests for the merge (write these before wiring anything up)

Cover at least:

| Case | Expected |
|---|---|
| Live vs live, different `addedAt` | Earliest `addedAt` wins; `watched` is OR |
| Tombstone (T2) vs older live (T1 < T2) | Removed |
| Tombstone (T2) vs newer live (T3 > T2) | Live, `addedAt` = T3, `removedAt` = T2 retained |
| Stale live (T1) + tombstone (T2) + re-add (T3) from three sources, all orderings | Live, `addedAt` = T3 |
| Watched flag on a stale record that gets discarded | Does not leak into the result |
| Re-add resets `watched` to false | Result unwatched even if the old record was watched |
| `addedAt === removedAt` | Removed |
| Record with no `removedAt` (legacy) vs record with no `removedAt` | Behaves exactly as the current union merge |
| Idempotence and order independence | `merge(a,b) == merge(b,a)`; `merge(merge(a,b),c) == merge(a,merge(b,c))`; `merge(x,x) == x` |

### Step 3: Local store

- Remove writes a tombstone to the local store (set `removedAt`, don't delete the record). This matters even when signed out, so that a film removed while signed out is not resurrected from remote on the next sign-in.
- Add applies the add rules above.
- Make the store expose live entries only by default. Keep access to raw records (including tombstones) internal, for sync only.

### Step 4: Sync

- Sign-in sync: fetch remote records, merge with local using the whole-watchlist merge, write the merged result to both local and remote.
- Subsequent writes (add, remove, watched toggle): ensure a stale device cannot overwrite newer remote state and lose a tombstone. Use whatever fits the existing write path, in this order of preference: (a) read-modify-write with the same merge function server-side, guarded by a DynamoDB conditional write or version attribute; (b) at minimum, merge with the latest remote state before writing. If the current code does last-write-wins on the whole record, this is the part that most needs care. Describe what you found and what you chose.
- If the table is one item per user, store tombstones alongside live entries in the same structure (they are records with `removedAt`). If it is one item per `(sub, filmId)`, tombstones are simply items with `removedAt` set; don't delete items on removal.

### Step 5: Consumers

- Every place that reads the watchlist must see live entries only: header count and popup panel, sidebar "Add to watchlist"/added state, "What to watch" page, mood filter counts, zero-result tone filter hiding, "too few films" thresholds, watch-provider filtering. Route this through the live-only accessor from Step 3 rather than adding `isLive` checks at each call site.
- Existing add/remove UI: no new controls. Point every existing remove path (film page sidebar toggle, popup panel, anywhere else you find one) at the new tombstoning remove, and every add path at the new add rules. Check that nothing still deletes records directly.
- Do not re-trigger mood scoring when a removed film is re-added and its scores are still on the record.

### Step 6: Verify

Beyond unit tests, check these scenarios end to end (two browsers or one browser plus a private window, both signed in as the same user):

1. Add film on A, sync to B. Remove on A. Sign in again on B: film stays removed on both.
2. Remove on A; B (offline or stale) still has it live. B syncs: film is removed on B, not resurrected on A.
3. Remove on A, then re-add on B after the removal. Sync both: film is live on both, unwatched, with `addedAt` equal to the re-add time.
4. Mark a film watched, remove it, re-add it: it comes back unwatched.
5. Remove a film while signed out, then sign in: it is not resurrected from remote.
6. Watched on A, unwatched copy on B, both live: after sync, watched is true on both.
7. Header count and the landing page filters never include removed films.

## Out of scope

- Poster-level hover controls (add/watched toggles on suggestion posters). This work is a prerequisite for them but they are a separate task.
- New add/remove UI (it already exists) and an undo toast after removal.
- Tombstone expiry or compaction.
- Server-authoritative timestamps. Timestamps come from client clocks; a badly skewed clock could mis-order a remove and re-add that are very close together. This is an accepted tradeoff at current scale.
- Any change to suggestion generation, mood scoring, the watched-flag UI, or the Letterboxd dev-only import script.
- A full watchlist screen, filtering or sorting changes.

## Report back

Short summary only: what the table and write path looked like, the approach taken for safe writes in Step 4, anything that deviated from this plan and why, and test results.
