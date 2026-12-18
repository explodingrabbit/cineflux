# Shared watchlist: live link and read-only page — Claude Code handoff

Design reference: https://claude.ai/artifact/EEaL15mSJfWh7X31hQ3Mzj (design canvas)

- **Build the shared page from:** "B. A bar says it's shared" and "B. On a phone".
- **Build the Share button from:** "Share 1. Button in the corner" and "Share on a phone".
- **Ignore:** everything marked "ruled out". Film pages don't change.
- The canvas approximates the app. Where it differs from existing components (spacing, icons, header, type), the components win.
- The B artboards have a `hasOwnList` tweak. Off shows the page for someone with no watchlist.

This plan is based on reading parts of the repo on 16–17 Dec 2026, not on running it. File and component names were right at that point, so check them first. If something differs materially, say so and adapt rather than forcing the plan.

Per `AGENTS.md`: one branch (`shared-watchlist`), one commit per numbered step, each leaving the app shippable.

## Goal

A signed-in user sends a link to their watchlist, usually from their phone. The other person opens it, usually on a laptop, with no account or install, and the two of them use the existing mood, genre and provider filters to decide what to watch.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Link | `/shared/<id>`, a random UUID re-encoded as 22 letters and digits, such as `/shared/1wHZ5Ruo3kBcDgy9EjMuLM`. One per user, the same every time they share | Shorter than a standard UUID, and simple to generate. Could be shortened later |
| Live or snapshot | Live: the page reads the sharer's current list each time it loads | The sharer's account already holds the list |
| Who can share | Signed-in users only. The Share button is hidden otherwise | A signed-out list exists only in that browser |
| Who can open a link | Anyone with it, no account needed | The point is sending it to someone else |
| Stopping sharing | Not in v1 | Deliberately deferred. See "Known limits" |
| What's shared | Every unwatched film, newest added first | The point is choosing together from the whole list |
| Filters | Same layout and behaviour as What to watch, including where picks are saved. No query string | Explicit requirement |
| Pre-set filters in the shared link | Not in v1 | Undecided; would need its own design later |
| Film pages | Unchanged. The browser's Back button returns to the shared list | No need for film pages to know where the visitor came from |
| Mood scores | Missing ones are filled in from the page, in the background | The films come from a real watchlist, so few should be missing, and the list shouldn't wait for an AI call |

## 1. Store the share link

**Table:** a new `cineflux-WatchlistShares`, on-demand billing, `ap-southeast-2`. One row per link:

| Field | |
|---|---|
| `shareId` | String, partition key. The ID in the link |
| `userId` | String. Whose list it opens |
| `createdAt` | ISO timestamp |

Plus a global secondary index, `userId-index`, with `userId` as its partition key and all fields projected, to find a user's existing link.

Creating the table and index is a manual step. Confirm the Amplify SSR role can use `GetItem` and `PutItem` on the table and `Query` on the index. Index permissions are separate (`table/cineflux-WatchlistShares/index/*`), so access to the table alone isn't enough. Add the table to the list in the README.

**Route:** `app/api/watchlist/share/route.ts`. Both methods use `getUserSub` and return `401` when signed out, like the sync route.

- `GET` looks the user up in the index and returns `{ shareId }`, or `{ shareId: null }` if they haven't shared before. It never creates one.
- `POST` does the same lookup and returns the existing link if there is one. Otherwise it generates an ID on the server, writes the row and returns it.

**The ID:** generate a version 4 UUID with `crypto.randomUUID()`, then re-encode it in base 62 (`0–9`, `A–Z`, `a–z`):

1. Remove the hyphens and read the 32 hex digits as one `BigInt`.
2. Convert it to base 62, and left-pad with `0` to 22 characters so every ID is the same length.

- Put this in a small pure function with its own tests. Don't add a package for it.
- The UUID has 122 random bits, so the ID can't be guessed and no rate limiting is needed.
- Letters and digits only, so the whole ID selects with a double-click and doesn't end in punctuation that apps might drop.
- Never derive the ID from the user ID. Write the row only if no row with that ID exists, and on the practically impossible clash, generate a new one.

**Duplicates are fine.** The index updates slightly after the table, so sharing for the first time on two devices at once could create two links. Both open the same list, so don't add locking to prevent it. If a lookup finds more than one, return the oldest, so the answer stays the same.

`share` is a static segment next to `app/api/watchlist/[filmId]`, so it takes priority over it. Confirm that holds.

## 2. Public read route

`GET /api/shared/[shareId]`. No sign-in.

- Not exactly 22 letters and digits (`/^[0-9A-Za-z]{22}$/`), or no matching row: `404` with a generic message. Check the format before querying DynamoDB.
- Otherwise find the user, call `queryWatchlistEntries`, and keep films that are live (`isLive`) and unwatched. Sort newest added first, using the same date the "Recently added" sort uses.
- **Return an explicit list of fields:** `filmId`, `title`, `year`, `posterPath`, `genres`, `runtime`, `tone`. Don't spread the entry. Entries round-trip any attribute that's on the row, so spreading one would leak whatever gets added later.
- **Never return** the user ID, any dates, watched or removed films, or the sharer's `providers` and region.
- For a film with no score, try `getCachedFilmTone`, as the sync route does. Don't call `generateFilmTone` here: it would hold up the whole list while films are scored. The page fills the gaps instead (step 4).
- Send `Cache-Control: no-store`, so the list is current.

**Saved providers for the viewer's region:** `GET /api/shared/[shareId]/providers?region=AU`. No sign-in.

- `region` must be two capital letters, otherwise `400`. An unknown share ID gives `404`, as above.
- Returns `{ films: { [filmId]: providers } }`, only for live, unwatched films whose saved providers are for that exact region and not stale. Use the same `isProvidersStale` rule the background refresh uses.
- Return only the provider list for each film. Never the region or the date it was fetched.
- This is what tells the page which films it still has to look up itself. It never fetches from TMDB.

## 3. Let the existing components take a shared list

Apart from the two label changes below, behaviour-neutral for What to watch: every new prop defaults to today's behaviour, and existing tests pass unchanged except where they assert on those labels.

**Labels**

Where an existing label says "your watchlist", change it to just "watchlist". Change it everywhere, so What to watch and the shared page use the same words and no component needs a prop for its wording:

| Today | Becomes |
|---|---|
| "Filter your watchlist by mood" | "Filter watchlist by mood" |
| Filters dialog title "Filter your watchlist" | "Filter watchlist" |

Leave every other existing label as it is. Search the components the shared page reuses for any other "your watchlist" and treat it the same way. Labels elsewhere in the app, such as the Watchlist panel and the header, are about the visitor's own list and stay unchanged.

**Poster status and controls**

`WatchlistGrid` takes each card's status from the entry and offers the watched eye. On the shared page:

- Status comes from the **recipient's own** watchlist, not the shared entry.
- The control is the bookmark: outline when the film isn't in their queue, filled accent when it is. Clicking toggles it, using the same rules as `statusAfterBookmark`.
- The bookmark is **always visible**, not only on hover, so it works on touch screens.
- If they've already watched a film, show the existing watched badge too. That's useful when choosing together.
- The grid items are memoised. Adding one film should re-render only its card.

## 4. The shared page

`app/shared/[shareId]/page.tsx`, plus a component that composes the same parts as `ManyFilmsHome`.

**Layout, top to bottom**

1. The global header, unchanged. Its buttons and badge still refer to the recipient's own list.
2. The shared bar, full width directly under the header. Not pinned; it scrolls away with the page.
   - Left: bookmarks icon and "You're viewing a shared watchlist" (phone: "Shared watchlist").
   - Right: a link to `/`. "Go to your watchlist" if they have one (phone: "Go to yours"), otherwise "Start your own watchlist" (phone: "Start your own"). Their list is only known in the browser, so don't flash the wrong label on load.
3. The existing `WatchlistHomeHeading`, unchanged: "What to watch?" with its usual "N of M unwatched films" subtitle, centred on desktop and left-aligned on phones. No Share button and no "Jump to suggestions" link. The shared bar above it already says whose list this is.
4. `WatchlistFilterBar`, then `WatchlistResultsSection`, with the mobile filter bar and filters dialog as on What to watch.

There is no Suggested row and no link to it.

**Entries**

Map each film to a `WatchlistEntry` so the existing filter, sort and count functions work untouched. The route sends no dates, so give each entry a made-up `addedAt` that follows its position. "Recently added" and "First added" then sort correctly.

**The made-up date must never be saved.** When the recipient adds a film, create a new entry with `addedAt` set to now, carrying over the genres, runtime and score.

**Never write the shared films to the watchlist store.** They live in page state only. Adding a film goes through the same path as adding a suggestion, so account sync works as normal.

**Loading and staying live**

- One request, through SWR, keyed by the share ID.
- Load the current list whenever the page is opened or refreshed. Don't poll, and don't refetch on focus, so films don't move while people are choosing.
- Coming Back from a film page, show the kept list straight away so scroll position can be restored. Refreshing it quietly at that point is fine.

**Filter state**

Use `useWatchlistFilterState`, exactly as `ManyFilmsHome` does. The picks are saved in the same place, so they carry over between the visitor's own What to watch page and any shared page, and they're still there after opening a film and pressing Back. Don't put filters in the URL.

Search text, sort and "Show all" also behave as they do on What to watch.

**Watch providers**

`useWatchlistProviderRefresh` works on the recipient's own watchlist, so it can't be reused directly. For the shared films:

1. Start only once the filters dialog has been opened, as on What to watch, and look up the viewer's region the same way.
2. Ask the providers route above for the sharer's saved data in that region. If the sharer is in the same country, most films come back here.
3. Fetch the rest one film at a time from the existing watch-providers route.
4. Keep everything in page state. Never write it to the viewer's watchlist.

If step 2 fails, carry on with step 3 for every film.

**Missing mood scores**

- Once the list has loaded, fetch a score for each film without one from the existing `GET /api/film/[id]/tone`, which scores the film if nobody has before.
- One film at a time, each tried once per page load, the same rules `sweepMissingTones` follows. That function works on the recipient's own watchlist, so share its queueing logic rather than calling it.
- Keep the scores in page state. Never write them to the recipient's watchlist. The route saves them to the shared cache, so the sharer's own list picks them up at its next sync.
- A failure leaves the film in the unscored group, with no error shown.

**Small lists**

With 5 or fewer films, show the plain grid without filters, search or sort, using the same threshold as What to watch. Choose this once per visit, as `app/page.tsx` does. Unlike What to watch's few-films page, there is no Suggested row underneath, at any list size.

**Empty and error states**

| Case | What shows |
|---|---|
| Link not found | "This link doesn't work. Check you have the whole address." plus the link to `/` |
| List has no unwatched films | "There's nothing unwatched on this list right now." |
| Request failed | An error message with a Retry button |

**Metadata:** title "A shared watchlist", and `noindex`.

## 5. Share button on What to watch

This comes last, so nobody can send a link before the page exists.

**When it shows**

- Only when the user is signed in and has at least one unwatched film. Otherwise it isn't rendered: no disabled button and no sign-in prompt.
- Auth is only known after load, so the button may appear a moment later. It mustn't shift anything when it does.
- Disable it while the sign-in sync is running, so a link can't be sent before the list has reached the account.

**Layout**

- A secondary `Button` labelled "Share", with a share icon, at the top right of the heading on both the few-films and many-films pages. Both use `WatchlistHomeHeading`, so add it there.
- **Desktop:** level with the title and in line with the right edge of the content. The title and subtitle stay centred on the page, so the button mustn't push them sideways.
- **Phone (768px and below):** the title is left-aligned, with the button to its right on the same row and at least 44px tall. Reserve that height so the page doesn't move when the button appears. The subtitle and "Jump to suggestions" go underneath.
- Keep the button the same width when its label changes to "Link copied", so nothing shifts.

**Behaviour**

- When the button first shows, `GET` the existing share ID, so later shares need no wait. Keep it in memory only, and clear it on sign-out.
- If there isn't one, create it with `POST` on the first press, with a brief loading state. Don't create one just because the page loaded.
- It always shares the full list, whatever filters are on.
- **Phones and tablets:** open the native share sheet with `navigator.share`. Closing the sheet isn't an error.
- **Desktop, or where that isn't supported:** copy the link, and change the label to "Link copied" for a couple of seconds, announced to screen readers.
- **First share on Safari:** browsers only allow sharing and copying shortly after a tap, so waiting for the `POST` can get the request refused. If that happens, keep the new ID and let the next press share straight away, with a label such as "Tap to share".
- **If copying fails for another reason:** show the link in a selectable field.
- **If creating the link fails:** show a short error and leave the button usable.

## Known limits

- **No way to stop sharing.** Anyone with the link can see the sharer's unwatched films, including ones added later, for as long as its row exists. Until there's a control for it, a link can be turned off by deleting that user's row by hand (or rows, if there are duplicates). Their next share then creates a new link.
- The share rows have to be deleted along with everything else if someone asks for their account data to be removed.
- The list is only as current as the account copy. Account writes fail silently today, so a failed one would leave a film missing until the next sync.

## Out of scope

- Any change to the layout or behaviour of the filters
- Any change to film pages, including a way back to the shared list
- A "stop sharing" control, link expiry, or more than one link per person
- Sharing while signed out, or prompting for sign-in from the Share button
- Sharing with filters already applied
- Showing who shared the list
- Updating the page while it's open
- "Add all", or merging a shared list into your own. It's easy to regret and tedious to undo
- Voting, shared shortlists, live sessions, profiles or follows

## Tests

- Share route: `401` when signed out; new IDs match the format; the encoding pads to 22 characters and gives a known output for a known UUID; a clash on write retries with a new ID; an existing link is returned rather than a new one created; with two links, the oldest is returned; `GET` never creates.
- Public route: bad and unknown IDs give `404`; watched and removed films are excluded; order is newest first; **the response has only the listed fields**, tested with an entry carrying extra attributes; a missing score is filled from the cache if it's there, and the route never waits on OpenAI.
- Providers route: bad region gives `400`; only films saved for that region and not stale are returned; the response never includes a region or date.
- Shared page providers: films the route returned aren't fetched again; the rest are fetched one at a time.
- Missing scores: requested one at a time, once each; a score that arrives moves its film out of the unscored group.
- Adding from a shared list saves the current time as `addedAt`, not the made-up one.
- Share button: not rendered when signed out or with nothing unwatched.
- The recipient's own data: seed a watchlist in storage, load a shared list, filter, search and fetch scores and providers, then confirm the stored watchlist is exactly as it was. Adding a film from the page changes only that film.
- Your own link: when the shared films are all on the recipient's watchlist, every poster shows as already on it.
- List sizes: an empty list shows the "nothing unwatched" message; 5 films show the plain grid with no filters and no Suggested row; 6 show filters, search and sort.
- Location: not requested until the filters dialog is opened.
- Keyboard: tabbing reaches the poster link and the bookmark as separate stops, and the bookmark is a button with `aria-pressed` and a label naming the film.
- What to watch: existing tests pass unchanged, apart from any that check the two renamed labels.

## Checks by hand

These need a real browser or device, so they aren't automated.

- [ ] Filter, scroll down, open a film, press Back: the filters and scroll position are restored.
- [ ] The Share button never overlaps or shifts the title, including just above 768px, while it says "Link copied", and when it appears after sign-in.
- [ ] Share from an iPhone, including the very first time, and open the link on a laptop in a private window.

## Worth checking before release

The privacy policy should say that sharing creates a link to your unwatched films, that anyone with the link can open it, that it stays up to date, and that people can ask for it to be removed. The providers route also reveals whether the sharer's films were checked in a given country, so someone trying every country code could work out theirs.

## As built: differences from this plan

Built on `shared-watchlist`, 18 Dec 2026. Everything above was built as written except for the following.

### Commits

Six, not five. A behaviour-neutral extraction sits between steps 3 and 4, because `AGENTS.md` keeps extractions out of feature commits:

- `useWatchlistFilterView` now holds the filters dialog state, the filtered queue and the scroll handling. What to watch and the shared page both use it.
- `createOnceEachSerialQueue` holds the tone sweep's run-once, one-at-a-time queueing. `sweepMissingTones` and the shared page each have their own instance.

### Step 1: table and permissions

- The table and `userId-index` were created with the CLI rather than by hand: on-demand billing, `shareId` as the partition key, all fields projected.
- The SSR role is `cineflux-ssr-compute-role`. Its DynamoDB access comes from the managed policy `cineflux-dynamodb-access`.
- `GetItem` and `PutItem` were already allowed through that policy's `table/cineflux-*`. The only thing missing was `Query` on `table/cineflux-WatchlistShares/index/*`, added as policy version v5. The policy simulator confirms all three for the role.
- The `cineflux-local-dev` user shares that policy, so it got the same access. The policy is now at AWS's limit of 5 versions, so the next change needs an old version deleted first.

### Step 2: public routes

- The film list is sorted on `addedAt` in the server code itself rather than with the "Recently added" comparator: that lives in a client module the routes can't safely run.
- The providers route copies each provider field by field (`id`, `name`, `logoPath`, `kind`), for the same reason the film list does.
- A missing or empty `region` on the providers route means `AU`, as on the film watch-providers route; only a malformed one gives `400`.

### Step 3: poster controls

- The bookmark's accessible label is always "Add {title} to watchlist", with `aria-pressed` saying whether it's on. Only the hover tooltip switches between "Add to watchlist" and "Remove from watchlist".
- The visitor's statuses go to the grid as a `statusByFilmId` map. Each card gets its own status, so adding a film re-renders only that card.
- The bookmark is not always visible after all. Like the controls on your own watchlist, it appears on hover or keyboard focus, and at rest the card shows only the film's status badge (queued or watched). On a touch screen, a visitor adds films from the film page.

### Step 4: shared page

- **Shared bar:** a fill with no top or bottom border, unlike the canvas, because an edge means pressable. It isn't shown when the link doesn't open a list.
- **Loading:** shows the existing loading spinner.
- **Request failed:** says "The watchlist couldn't be loaded." with Retry.
- **Link not found:** the link to `/` uses the bar's own wording ("Go to your watchlist" or "Start your own watchlist"), shown once that's known.
- **Nothing unwatched:** shows the bar and the message, without the heading. The heading's own empty subtitle says "your list".
- **Mood scores** fetched on the page are kept for the whole visit, not just while the page is open, so Back doesn't drop them.
- **Providers:** films the sharer's saved data doesn't cover are fetched one at a time but back to back, without the background refresh's 1.5s gap.
- **Page title:** "A shared watchlist" as written, without the "— Cineflux" suffix the legal pages use.

### Step 5: Share button

- **Where it shows:** `WatchlistHomeHeading` takes a `canShare` prop, set on the few-films and many-films pages and left off on the shared page.
- **Space and width:** the button sits in a new title slot on `PageHeading`. The 44px phone row is only reserved on headings that have that slot. The button keeps one width because all three labels ("Share", "Link copied", "Tap to share") are laid over each other.
- **Share sheet or copy:** the native share sheet is used where `navigator.share` exists and the pointer is coarse. Everywhere else the link is copied.
- **Errors:** a failed create shows "Couldn't create the link. Try again." When copying fails for another reason, the link appears in a selectable field. Both sit just below the button, outside the layout, so nothing moves.

### Verification

- Every automated test in "Tests" was written and passes. 850 tests in the suite pass, along with `tsc` and `lint`.
- The shared page was checked in a browser at desktop and phone widths with the share API mocked.
- The Share button is covered by unit tests only: sign-in wasn't possible in the browser. Its placement was checked with a stand-in of similar size in its slot at 1280px, 780px and 390px.
- The "Checks by hand" list above is still open.
