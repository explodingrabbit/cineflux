# Upvotes and grouping by priority on What to watch — Claude Code handoff

Follows the shared watchlist work (`claude/shared-watchlist-plan.md`, `claude/share-options-plan.md`, `claude/shared-history-plan.md`), all built. Don't change those plans. Where this plan and the code disagree, the code wins: check file and function names first, and say so if something differs materially.

Design reference: https://claude.ai/artifact/K3uxacq8jvDm24xggrsEKN ("Cineflux priority wireframes", lo-fi, so the components win on spacing, type and icons).

- **Grid 1** and **Grid 2**: What to watch with grouping off and on.
- **Shared 1** and **Shared on a phone**: the shared page, with counts.
- **Ignore:** the three film page artboards. Film pages don't change in this work.
- **Differences from the canvas:** the upvote toggle sits in the top-left corner and appears on hover; an upvoted film keeps a filled arrow there (see step 4). "Group by priority" sits next to the sort dropdown.

Per `AGENTS.md`: one branch (`upvotes`), one commit per numbered step, each leaving the app shippable.

## Goal

Signed-in users upvote films on What to watch, on their own list or on a shared one. Upvotes belong to a watchlist, so everyone who upvotes films on the same shared list adds to the same counts, and the owner sees those counts on their own What to watch. A toggle groups the grid so the most-upvoted films come first.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| What an upvote is | One record per watchlist, film and account: "this account upvoted this film on this watchlist" | Asked for: several people's upvotes appear on the same shared list |
| Which watchlist | Identified by the owner's account (their Cognito sub), never by the share ID | A share ID can change (stop and share again); the owner's list doesn't |
| Who can upvote | Signed-in users only. The toggle isn't rendered when signed out: no disabled control and no sign-in prompt | Same pattern as the Share button. One upvote per account per film per list |
| Where | Poster grid on What to watch and on the shared page only | Asked for. Film pages, suggestion posters and the Watchlist panel are out of scope |
| What people see | Counts only. Nobody sees who upvoted, including the owner | Names aren't needed to decide, and keeping them private keeps the public route simple |
| The owner's own page | Shows the full count for each film: the owner's upvote plus everyone else's on their list | The point: others can boost priority on your list |
| Icon | Phosphor `ArrowFatUp`: outline when off, fill when on | An arrow reads as "move up", not a rating or review. The star already means ratings |
| Colour | Orange (the accent) when you've upvoted. A neutral filled arrow when only others have | Brand guide: orange marks what's yours |
| Count label | Shown beside the arrow when the count is 2 or more. A count of 1 is just the filled arrow | "1" next to your own arrow says nothing new |
| Watched or removed films | Upvote rows are left alone. What to watch only shows unwatched films on the list, so they stop showing | Nothing to clean up; un-marking or re-adding a film restores its count |
| Stopping sharing | Deletes every other account's upvotes on that list. The owner's own upvotes stay | Matches "nothing kept" when sharing stops (`share-options-plan.md`); the owner's upvotes are personal priority |
| Grouping | A toggle, "Group by priority", next to the sort dropdown. On: upvoted films first, most upvotes first, then the rest, each in the current sort order | Asked for. A toggle, not a sort, so it works with every sort |
| Grouping default | Off on What to watch, on for the shared page. Remembered separately for each, wherever the sort choice is remembered today | Helping people decide is the point of the shared page; a user's own order shouldn't change unasked |
| Storage | Account only, no local storage copy. Loaded with each page and kept in memory | Signed-in only, so there's nothing to sync from signed-out use |
| Freshness | Counts load with the page. No polling or live updates | Same as the rest of the shared page today. Live updates can follow (see "Out of scope") |

## 1. Store upvotes

**Table:** a new `cineflux-Upvotes`, on-demand billing, `ap-southeast-2`. One row per upvote:

| Field | |
|---|---|
| `ownerId` | String, partition key. The watchlist owner's Cognito sub |
| `filmVoter` | String, sort key: `<filmId>#<voterId>`, e.g. `694#a1b2…` |
| `filmId` | Number. The TMDB ID |
| `voterId` | String. The upvoter's Cognito sub (the same as `ownerId` for the owner's own upvotes) |
| `createdAt` | ISO timestamp |

Plus a global secondary index, `voterId-index`, with `voterId` as its partition key, keys-only projection. It's only needed to find and delete someone's upvotes when they ask for their account data to be removed.

Creating the table and index is a manual step. Confirm the Amplify SSR role can use `GetItem`, `PutItem`, `DeleteItem`, `Query` and `BatchWriteItem` on the table and `Query` on the index. Index permissions are separate (`table/cineflux-Upvotes/index/*`). Add the table to the list in the README.

**Why this shape:** every read the app makes is one `Query` on the owner's partition (all upvotes on one list), from which counts and "did I upvote this" are both worked out in code. Lists are small, so this stays cheap.

**Helpers** in `lib/upvotes.ts`, tested on their own:

- `queryUpvotes(ownerId)` → all rows for that list. Paginate if `LastEvaluatedKey` comes back.
- `summariseUpvotes(rows, viewerId?)` → `{ [filmId]: { count, mine } }`. `mine` is only ever computed on the server for the signed-in caller.
- `putUpvote(ownerId, filmId, voterId)` → conditional write; ignore the condition failure, so upvoting twice keeps one row and the first `createdAt`.
- `deleteUpvote(ownerId, filmId, voterId)` → idempotent.
- `deleteOthersUpvotes(ownerId)` → deletes every row on the list whose `voterId` isn't `ownerId`, in batches of 25. Retries unprocessed items.

## 2. Routes

**Your own list** (all use `getUserSub` and return `401` when signed out, like the sync route):

- `GET /api/upvotes` → `{ films: { [filmId]: { count, mine } } }` for the caller's own list (`ownerId` = caller).
- `PUT /api/upvotes/[filmId]` and `DELETE /api/upvotes/[filmId]` → the caller's own upvote on their own list. Return the film's new `{ count, mine }`.

**A shared list:**

- `GET /api/shared/[shareId]/upvotes` → `{ films: { [filmId]: { count, mine } } }`. No sign-in needed: signed out, `mine` is always `false`. Signed in, `mine` reflects the caller's upvotes on that list. Send `Cache-Control: no-store`.
- `PUT /api/shared/[shareId]/upvotes/[filmId]` and `DELETE …` → sign-in required (`401` otherwise). Resolve the share to its owner, then write or delete the caller's upvote on the owner's list. Return the film's new `{ count, mine }`.

**Checks on every route:**

- `filmId` must be a positive integer, otherwise `400`. Share IDs are checked against `/^[0-9A-Za-z]{22}$/` and looked up exactly as the public shared route does; unknown gives `404`.
- On `PUT` to a shared list, the film must be live and unwatched on the owner's list (`isLive`, as the public route filters), otherwise `404`. This stops people adding upvotes for films that aren't there. `DELETE` needs no such check.
- **Never return** a voter ID, the owner ID or any dates. Counts and `mine` only. Build responses from explicit fields; don't spread rows.

**Stopping sharing:** in the existing `DELETE` on the share route, after deleting the share rows, call `deleteOthersUpvotes(ownerId)`. If it fails, still report sharing as stopped (the link no longer works either way) and log the failure; the rows can be cleaned up by hand.

## 3. Client state

`lib/hooks/useUpvotes.ts`, taking either nothing (your own list) or a share ID:

- Fetches the matching `GET` route through SWR. On your own list, only once the user is known to be signed in. On a shared list, always (signed-out viewers still see counts).
- Exposes `getUpvotes(filmId)` → `{ count, mine }` and `toggleUpvote(filmId)`.
- `toggleUpvote` updates `mine` and `count` straight away, then calls `PUT` or `DELETE`, and replaces that film's numbers with the response. On failure, roll that film back and show the app's usual short error. Don't retry automatically.
- Ignore a second toggle on the same film while its request is in flight.
- Refetch when the user signs in or out, so `mine` is right.

**Your own link:** when a signed-in owner opens their own shared link, the shared routes already treat them as a voter on their own list, so `mine` and `count` are correct with no special case. Check this in tests.

## 4. The toggle on posters

In `WatchlistGrid`, used by both What to watch and the shared page:

**Placement and visibility**

- Top-left corner of the poster, mirroring the existing control in the top-right (the watched eye on What to watch, the bookmark on the shared page). Same 44px hit area and dark backing as that control.
- Shown on hover and on keyboard focus within the card, the same way the watched eye is.
- When the film has any upvotes, the arrow (and count, if 2 or more) stays visible without hovering, so priority can be seen at a glance.
- On touch screens, follow whatever the watched eye does today. Touch handling for hover controls is being worked on separately, so don't invent a new pattern here.
- Signed out: no button. If the film has upvotes, show the same arrow and count as a static indicator (not a button) with an accessible label.

**States**

| State | Shows |
|---|---|
| No upvotes | Outline arrow, on hover only |
| Only you | Orange filled arrow, always visible |
| You and others | Orange filled arrow with the count, always visible |
| Only others, 1 | Neutral filled arrow, always visible. Still a button for a signed-in user, who can add theirs |
| Only others, 2 or more | Neutral filled arrow with the count, always visible |

**Accessibility**

- A real `button` with `aria-pressed` and a label naming the film and count, such as "Upvote Stalker, 3 upvotes".
- A separate tab stop from the poster link and the existing corner control.
- Clicking the toggle never opens the film.

The grid items are memoised. Toggling one film should re-render only its card.

## 5. Group by priority

**The toggle**

- A switch button labelled "Group by priority", directly next to the sort dropdown in `WatchlistFilterBar` (`role="switch"`, `aria-checked`). On phones it goes wherever the sort control goes.
- Hidden when no film in the current list has an upvote, since grouping would change nothing.
- Remembered as in "Decisions": one value for What to watch and one for shared pages, stored the same way as the sort choice.

**What grouping does**

1. Apply search and filters as today.
2. Split the results into films with at least one upvote and the rest.
3. Order the upvoted films by count, highest first, then by the current sort (including Best match and Shuffled). Order the rest by the current sort.
4. Then apply the 10-film limit and "Show all", so the first page shows the most-upvoted films first.

Put this in a pure function next to the existing sort and filter functions, so it can be tested without rendering.

**Display**

- Two headed sections, as in Grid 2: "Priority" with the count of upvoted films, then "Everything else" with its count.
- If one part is empty, leave out its heading and show the other part as the normal grid.
- The existing results count still counts all matching films.

**Toggling while looking**

Upvoting or un-upvoting a film while grouped changes its count and may move it. To stop cards jumping under the cursor, don't re-group straight away: keep the current order until the user changes a filter, the sort or the grouping toggle, or reloads the page. The card's arrow and count update immediately; only its position waits. Same rule on both pages.

## 6. Shared page wiring

- Call `useUpvotes(shareId)` and pass its numbers to the grid and the grouping function.
- A signed-in viewer can upvote any film on the list, whether or not it's on their own watchlist. It counts on the owner's list only. It doesn't add the film to the viewer's watchlist and doesn't appear on their own What to watch.
- Signed-out viewers see counts and can use grouping, but have no toggle.
- The public route `GET /api/shared/[shareId]` doesn't change. Upvotes come from their own route so the list itself stays cacheable by SWR and the "only the listed fields" test stays as it is.

## Known limits

- Counts don't update while a page is open. Others' upvotes appear on the next load.
- Anyone signed in who has the link can upvote films on it. That's the same trust model as viewing: the owner chooses who gets the link, and stopping sharing clears others' upvotes.
- Upvotes on watched or removed films stay in the table. They're invisible, and come back if the film is un-marked or re-added.
- Upvote rows, both those a person made and those on their list, have to be deleted with everything else if they ask for their account data to be removed. Use `voterId-index` for the first and the partition for the second.

## Out of scope

- Upvoting from film pages, suggestion posters, the Watchlist panel or the header
- Upvoting while signed out, or prompting for sign-in from the toggle
- Showing who upvoted
- Live updates (polling or WebSockets). If added later, the shared upvotes route is the thing to poll, and the "don't re-group while looking" rule already covers films moving
- Sorting by upvote count as a sort option
- Upvotes feeding suggestions
- Any change to filters, film pages or the share flow, apart from clearing others' upvotes when sharing stops

## Tests

- Helpers: `summariseUpvotes` counts per film and sets `mine` only for the given viewer; `putUpvote` twice keeps one row and the first `createdAt`; `deleteOthersUpvotes` removes every voter except the owner and retries unprocessed items.
- Own-list routes: `401` when signed out; bad `filmId` gives `400`; writes go to the caller's own partition only.
- Shared routes: unknown or malformed share ID gives `404`; `GET` works signed out with `mine` false; `PUT` and `DELETE` need sign-in; `PUT` for a film not live and unwatched on the list gives `404`; writes land in the owner's partition with the caller as voter.
- **No route ever returns a voter ID, the owner ID or a date**, tested with rows carrying extra attributes.
- Own link: the owner opening their own shared link sees `mine` for their upvotes and the same counts as on What to watch.
- Stopping sharing deletes other accounts' upvotes and keeps the owner's.
- `useUpvotes`: no request on your own list when signed out; toggling updates immediately, takes the server's numbers after, and rolls back on failure; a second toggle during a request is ignored; signing in or out refetches.
- Grouping function: upvoted films first, highest count first, ties in the current sort, for every sort option; filters and search apply before grouping; the 10-film limit applies after; an empty part produces no section.
- Re-grouping waits: toggling an upvote while grouped doesn't move the card until a filter, the sort or the toggle changes.
- Toggle states: each row of the states table renders as described; the count label only appears at 2 or more; signed out renders a static indicator, not a button.
- Keyboard: the upvote toggle, poster link and corner control are three separate tab stops; the toggle has `aria-pressed` and a label naming the film and count; clicking it doesn't navigate.
- Grouping toggle: hidden when nothing is upvoted; remembered separately for What to watch and shared pages.
- What to watch and the shared page: existing tests pass unchanged with no upvotes.

## Checks by hand

- [ ] Upvote two films on your own list. Share it. Open the link signed in to a second account and upvote one of the same films and one other: counts show 2 and 1, orange where the second account upvoted.
- [ ] Open the link with a third account: it sees the same counts, all neutral, and adding its own upvote makes one of them 3.
- [ ] Back on the owner's What to watch, after a reload: the same counts, with the owner's own upvotes in orange.
- [ ] Open the link signed out in a private window: counts show, no buttons, grouping on.
- [ ] Stop sharing, then share again: the new link shows only the owner's upvotes.
- [ ] Hover, focus and click the toggle on a few posters: the poster never opens, nothing shifts, and upvoted films keep their arrow after un-hovering.

## Worth checking before release

The privacy policy should say that upvotes are stored with the account; that anyone signed in with a shared link can upvote films on it; that upvote counts (not names) are visible to anyone with the link and to the list's owner; and that stopping sharing removes other people's upvotes.
