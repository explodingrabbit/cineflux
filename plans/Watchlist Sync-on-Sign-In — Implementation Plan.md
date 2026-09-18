# Watchlist Sync-on-Sign-In — Implementation Plan

2026-09-18 · @Someone

This plan defines a single authenticated API route that merges a signed-in user's local (localStorage) watchlist with their DynamoDB-persisted watchlist on sign-in, using a simple union with an earliest-addedAt tiebreak.

## Context & goal

Cineflux's watchlist is currently local-only: entries live in localStorage, added via the sidebar button on film detail pages or the header popup panel (no watched/unwatched state, filtering or sorting yet — out of scope here too).

Auth is moving to AWS Cognito (User Pools, passwordless email OTP), with a planned `cineflux-Watchlists` DynamoDB table keyed by the Cognito `sub` claim. This plan covers the one new piece that connects those two: a single API route, called once per sign-in, that reconciles whatever's in localStorage against whatever's already stored for that user in DynamoDB, so the person never loses watchlist entries when they sign in on a new device or after clearing local storage.

Goal: after this route runs, DynamoDB holds the merged, authoritative watchlist, and the client's localStorage is overwritten to match it — localStorage becomes a cache of the server state, not a second source of truth.

## Trigger & flow

The route fires once, right after the client receives a valid Cognito session — not on every app load, and not polled. The client already holds the local watchlist in localStorage at that moment, which is what makes sign-in the natural sync point.

```mermaid
sequenceDiagram
    participant Client
    participant Cognito
    participant SyncRoute as Sync API route
    participant DB as cineflux-Watchlists

    Client->>Cognito: Sign in (email OTP)
    Cognito-->>Client: Session token
    Client->>SyncRoute: POST /api/watchlist/sync<br/>(local watchlist + session token)
    SyncRoute->>Cognito: Verify token, derive sub
    SyncRoute->>DB: Get item (key: sub)
    DB-->>SyncRoute: Existing watchlist (or none)
    SyncRoute->>SyncRoute: Merge (union, earliest addedAt)
    SyncRoute->>DB: Put merged watchlist
    SyncRoute-->>Client: Merged watchlist
    Client->>Client: Overwrite localStorage with merged list
```

After this point in the session, DynamoDB is the source of truth; the client only reads/writes localStorage as an offline mirror until the next sign-in.

## Data contract

Field shapes below assume the current local watchlist entry is `{ filmId, addedAt }` — confirm against the actual localStorage shape before implementing (see Open questions).

| Direction | Field | Notes |
| --- | --- | --- |
| Request | `entries` | Array of local watchlist entries (`filmId`, `addedAt`) |
| Request | (auth) | Cognito session token, read from cookie/header per whatever Amplify's session handling already does — never a user ID in the body |
| Response | `entries` | The merged, deduped array — same shape as request — for the client to write back into localStorage |
| Response | `status` | Simple success/error signal so the client knows whether the overwrite is safe |

DynamoDB item (`cineflux-Watchlists`):

| Field | Notes |
| --- | --- |
| `sub` (partition key) | Cognito `sub` claim |
| `entries` | Same merged array |
| `updatedAt` | Server-set timestamp, useful for debugging sync issues later |

## Merge logic

1. Dedupe key is `filmId`. A film present in both the local list and the DB record collapses to one entry.
2. If a film appears in both lists with different `addedAt` values, keep the earlier one. Rationale: this is the same person's own actions across devices, not a conflict between two different actors — the earlier timestamp reflects when they first decided to track the film, which is the more meaningful "curation intent" date to preserve for display order.
3. If a film appears in only one list, it carries over as-is.
4. Sort the merged result by `addedAt` ascending (or whatever order the watchlist panel currently renders in) — there's no separate sorting feature to build here, just a deterministic order after merge.
5. Treat the merge as a pure set-union, not an append, so re-running the sync with the same input is idempotent — safe to retry after a flaky network response without creating duplicates or shifting timestamps.

## Edge cases, accepted risks & out of scope

**Handle explicitly:**

- Empty local list + existing DB record (new device, first sync there): DB list wins outright, no merge needed.
- Empty DB record + populated local list (first-ever sign-in for this user): local list becomes the seed record.
- Malformed or missing `filmId` entries in the local payload: drop them rather than failing the whole sync.

**Accepted risk (not solved by this route):**

- Two tabs or devices signing in around the same time could both read the DB, merge locally, and write back — last write wins, and could drop the other session's additions. Worth accepting at current traffic/usage scale rather than adding locking or conditional writes now.

**Explicitly out of scope:**

- Cross-device *removal*. This merge is add-only — union of two lists can't distinguish "never added" from "added then removed elsewhere," so a film removed on one device could be resurrected by a stale local copy syncing from another. Solving this needs a tombstone/removedAt marker, which isn't worth building until the watchlist feature actually supports removal.
- Watched/unwatched state, filtering, sorting UI, or a full watchlist screen — all already excluded from the watchlist MVP scope.
- Any conflict-resolution UI (e.g. asking the user to pick between two versions). This route resolves everything silently server-side.

## Open questions

- [ ] Confirm the actual local watchlist entry shape in the current codebase (this plan assumes `filmId` + `addedAt`) before implementing the merge.
- [ ] Confirm how Amplify/Cognito session context is read inside a Next.js App Router route handler in this repo, so the route verifies the session server-side rather than trusting a client-supplied ID.
- [ ] Decide whether sync failures (e.g. DynamoDB write error) should block sign-in, or sign the user in regardless and retry the sync silently later.
