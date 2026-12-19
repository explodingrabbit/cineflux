# Shared watchlists you've opened — Claude Code handoff

Follows the shared watchlist and sharing options work (`claude/shared-watchlist-plan.md`, `claude/share-options-plan.md`), both built. Don't change those plans. Where this plan and the code disagree, the code wins: check file and function names first, and say so if something differs materially.

Design reference: https://claude.ai/artifact/EEaL15mSJfWh7X31hQ3Mzj, the "Shared watchlists you've opened (lo-fi)" row: **History 1**, **History 2** and **History on a phone**. Lo-fi, so the components win on spacing, type and icons.

Per `AGENTS.md`: one branch (`shared-history`), one commit per numbered step, each leaving the app shippable.

## Goal

Someone who has opened a shared watchlist can get back to it later from the landing page, without finding the original message.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Where it's stored | This browser only, in local storage. Not synced to the account | A link someone sent you is tied to where you opened it. Works signed out |
| What's stored | Share ID, name, unwatched film count, first 4 poster paths and when last opened | Enough to recognise a list without fetching anything |
| How fresh | As of the last visit. The card says when | Fetching every list on each landing page load isn't worth it |
| Order and size | Most recently opened first, at most 10 | Older ones drop off |
| Your own link | Never listed | You already have your own list |
| Stopped or broken links | Removed from the list when a visit returns not found | Nothing to show for a link that doesn't work |
| Removing by hand | Not offered | With a cap of 10, old entries drop off on their own |
| Signing out | Clears it, like recently viewed films | The next person on this browser shouldn't see it |
| Where it shows | Bottom of What to watch (both modes) and of the first-visit page | Someone who only opens shared links has no What to watch page |

## 1. Store

`lib/hooks/useSharedHistory.ts`, following `useFilmHistory`: a `createPersistedStore` with a validator and an empty fallback.

**Key:** `cineflux:shared-history`. It isn't one of the four film-cache prefixes, so the local storage clean-up leaves it alone. Add it to the "not safe to delete" list in the README or wherever those keys are documented.

**Entry:**

| Field | |
|---|---|
| `shareId` | 22 letters and digits |
| `name` | String or `null` |
| `filmCount` | Unwatched films at last visit |
| `posterPaths` | Up to 4, in the list's own order (newest added first), `null` for films without a poster |
| `viewedAt` | ISO timestamp of the last successful visit |

**Validator:** drop any entry whose `shareId` doesn't match `/^[0-9A-Za-z]{22}$/` or whose fields have the wrong types, rather than rejecting the whole list.

**Functions:**

- `recordVisit(snapshot)`: replace any entry with the same ID, put it first, cap at 10 by dropping the oldest.
- `removeEntry(shareId)`: used when a link returns not found, and to drop your own link (step 3). Does nothing if there's no entry.
- `clearSharedHistory()`: registered with `onSignOut`, as `useFilmHistory` does.

The hook returns entries newest first. It must render nothing on the server and on the first client render, as the existing stores do, so there's no hydration mismatch.

## 2. Record visits on the shared page

In the shared page component:

- **Successful load:** call `recordVisit` with the ID, the response's `name`, the number of films, and the first 4 poster paths. Do it once per load, not on every SWR revalidation. A background refresh after Back can update the snapshot quietly without moving anything on screen.
- **Not found:** call `removeEntry`. A mistyped link has no entry, so nothing happens.
- **Other errors** (network, `500`): change nothing.
- **Your own link:** if the viewer is signed in and the ID matches their own share ID, don't record it. Reuse whatever the Share button uses to fetch the user's share ID (the `GET /api/watchlist/share` call), and don't add a second fetch if it's already cached. If the check can't be done (signed out, request failed), record it. Step 3 filters again.

## 3. "Shared watchlists" section

A `SharedHistorySection` component. Renders nothing when there are no entries.

**Placement:** the last thing in the page's main content:

- What to watch, many-films mode: after the Suggested row.
- What to watch, few-films mode: after the Suggested row.
- First-visit page: at the bottom.

On What to watch, drop any entry whose ID matches the user's own share ID, and remove it from storage while you're there.

**Heading:** "Shared watchlists" (`h2`, the same style as other section headings on the page).

**Card** (desktop, 4 across, wrapping; phone, one per row):

- The whole card is one link to `/shared/<id>`.
- Up to 4 small posters in a row (3 on phones), using the existing poster component and its placeholder for missing images. Decorative: `alt=""`.
- The name, or "A shared watchlist" without one. Long names truncate on one line.
- A meta line: "32 films · viewed 2 days ago". Use `Intl.RelativeTimeFormat` for the time ("today", "yesterday", "3 days ago", "last month"). Singular "1 film".
- No remove button.

**Phone:** rows instead of cards. Leave room at the bottom of the page so the fixed "Set the mood" button doesn't cover the last row.

## Known limits

- Counts and posters are from the last visit and can be out of date. The "viewed" time says so.
- A stopped link stays listed until you open it (and get the not-found page) or newer visits push it out of the 10.
- Opened on a phone, it won't be listed on a laptop.

## Out of scope

- Syncing the list to the account
- Fetching current counts, names or posters when the landing page loads
- Renaming or removing entries by hand
- Showing it anywhere else (header, Watchlist panel, film pages)

## Tests

- Store: `recordVisit` puts the entry first, replaces an existing one and caps at 10; `removeEntry` removes only that entry and ignores an unknown ID; invalid entries are dropped and valid ones kept; sign-out clears it.
- Shared page: a successful load records once, with the name, count and first 4 posters; not found removes the entry and doesn't add an unknown ID; a `500` changes nothing; the viewer's own link isn't recorded.
- Section: renders nothing with no entries; newest first; name or "A shared watchlist"; "1 film" vs "N films"; relative time; no remove button; the viewer's own link is never shown.
- Placement: present at the bottom of What to watch in both modes and of the first-visit page.
- Each card is a single link and a single tab stop.
- Server render and first client render show nothing for the section.
- Existing What to watch and first-visit tests pass unchanged.

## Checks by hand

- Open two shared links in a private window, go to `/`: both listed on the first-visit page, newest first. Open one again, it moves to the top.
- Stop sharing one of them from the sharer's account, open it from the list: not-found page. Back on `/`, it's gone.
- On a phone, scroll to the bottom of What to watch: the last row isn't covered by "Set the mood".
