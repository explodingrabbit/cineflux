# Sharing options: watchlist name, options dialog and stop sharing — Claude Code handoff

Follows the shared watchlist feature (`claude/shared-watchlist-plan.md`), which is already built. Don't change that plan. Where this plan and the code disagree, the code wins: check file and function names first, and say so if something differs materially.

Design reference: https://claude.ai/artifact/EEaL15mSJfWh7X31hQ3Mzj (lo-fi; the components win on spacing, type and icons)

- **Name 1** and **Name on a phone**: the first-share dialog.
- **Name 3**: the shared bar with the name.
- **Options 1** and **Options on a phone**: the Share button once you have a link.
- **Stop 2** and **Stop sharing on a phone**: the confirm.
- Ignore the "Shared watchlists you've opened" row. That's a separate piece of work.

Per `AGENTS.md`: one branch (`share-options`), one commit per numbered step, each leaving the app shippable.

## Goal

What to watch keeps a single Share button. The first time you share, you name the list. After that, Share opens a dialog with the link, the name and a way to stop sharing. Viewers see whose list it is.

## Decisions

| Decision | Choice |
|---|---|
| Controls on the page | Only the existing Share button. No separate Rename or Stop sharing link |
| Name | Asked on first share. Field "Watchlist name", defaulting to "&lt;first name&gt;'s watchlist" from the sign-in. Editable later in the options dialog |
| Empty name | Allowed. Viewers see "a shared watchlist" |
| Where the name lives | Only on the share row. No copy kept anywhere else |
| Stopping | Deletes every share row the user has, so the name goes too. Nothing kept: no `stoppedAt`, no old link or name |
| Sharing again | Exactly like a first share: new ID, name dialog with the default name again |
| What a stopped link shows | The existing not-found state. Nothing says it was stopped rather than mistyped |
| Name visibility | Public to anyone with the link, including link previews in messaging apps. The sharer sees and edits it before sharing |

## 1. Name, rename and delete on the share routes

**Permissions (manual step):** add `UpdateItem` and `DeleteItem` on `cineflux-WatchlistShares` to the Amplify SSR role. `GetItem`, `PutItem` and `Query` on `userId-index` are already granted.

**First name (manual step, Cognito):** as of 19 Dec 2026 the Google identity provider maps only `email` and `username`. Before step 3:

1. Add an attribute mapping: user pool `given_name` ← Google `given_name`.
2. Make sure the Google provider's authorized scopes include `profile` (e.g. `openid email profile`).
3. Make sure the app client can both read and write `given_name`. Read puts it in the ID token; write is needed for Cognito to store a mapped attribute, or Google sign-in can fail.

Existing users only get `given_name` after their next Google sign-in. Refreshing tokens doesn't fetch it, because refresh never contacts Google. Until then the name field starts empty. To test on your own account, sign out and back in after the change.

**Row:** add an optional `name` string. Rows without one (existing links) behave as an empty name.

**Clean the name** in one small pure function, used by every route that accepts it:

- Trim, collapse runs of whitespace to one space, remove control characters.
- At most 40 characters after cleaning; longer gives `400`.
- Empty after cleaning: store no `name` attribute.
- Never render it as HTML anywhere. React's escaping is enough; don't use `dangerouslySetInnerHTML`.

**`app/api/watchlist/share/route.ts`** (all methods: `getUserSub`, `401` when signed out):

- `GET`: returns `{ shareId, name }` for the oldest row, or `{ shareId: null, name: null }`. Still never creates.
- `POST`: body `{ name }`. Returns the existing link if there is one, without changing its name. Otherwise creates the row with the cleaned name. The index updates slightly after the table, so if the index returns a row that `GetItem` no longer finds (just stopped), create a new one instead.
- `PATCH` (new): body `{ name }`. Updates `name` on every row the user has (duplicates included), removing the attribute if it's empty. Condition each update on `userId` matching the caller. No rows: `404`.
- `DELETE` (new): queries the index and deletes every row, each conditioned on `userId` matching the caller. No rows: `204` anyway. Any delete failing: `500`; rows already deleted stay deleted and pressing again finishes the job.

## 2. Public route and shared page

**`GET /api/shared/[shareId]`:** add `name` (string or `null`) to the response, alongside `films`. Update the explicit field list and its test. Still no user ID, dates, providers or region.

**Shared bar:**

| | With a name | Without |
|---|---|---|
| Desktop | "You're viewing **Sam's watchlist**" | "You're viewing a shared watchlist" (as today) |
| Phone | "**Sam's watchlist**" | "Shared watchlist" (as today) |

The right-hand link doesn't change. Long names truncate with an ellipsis on one line; the full name is in the element's `title`.

**Heading:** unchanged, "What to watch?".

**Metadata:** title is the name, or "A shared watchlist" without one. This needs the name on the server, so look it up in `generateMetadata` with the same share lookup the route uses (row only, not the films). Keep `noindex`. An unknown ID keeps the current not-found metadata.

## 3. Share button and dialogs

What to watch keeps one Share button, in the same place, shown under the same conditions as today. Nothing else is added to the page.

**First share (no link):** Share opens the name dialog ("Share your watchlist"; a bottom sheet on phones).

- "Watchlist name" field, focused with its text selected, `maxlength` 40. Default: "&lt;first name&gt;'s watchlist", using `given_name` from the Cognito ID token (see the manual step in step 1). If the claim is missing, start empty.
- Helper text: "Anyone with the link will see this name. The link stays up to date as your watchlist changes."
- Buttons: "Cancel" and "Share" (primary). Enter submits.
- Share: `POST` with the name, then open the share sheet or copy the link, as today. If Safari refuses because the request took too long, keep the new link and change the button to "Tap to share" (the existing fallback, now inside the dialog). Close the dialog once shared or copied.
- If creating the link fails, show a short error in the dialog and keep it open.

**Once there's a link:** Share opens the options dialog ("Share your watchlist").

- One line: "Anyone with the link can see your unwatched films, including ones you add later."
- "Watchlist name" field, prefilled from `GET`. Saved with `PATCH` when the dialog closes, only if it changed. If the save fails, show a short error and keep the dialog open with the edited name.
- Desktop: the link in a read-only field, and "Copy link" (primary). Show "Link copied" briefly, at a fixed button width.
- Phone: "Copy link" and "Share link" side by side, Share link as the primary button. The tap on Share link counts as the user's tap, so Safari allows the share sheet.
- Desktop footer: "Stop sharing" as a red text button on the left, "Done" on the right. Phone: "Stop sharing" sits above the two action buttons, and the sheet closes with ✕ or a swipe; there's no Done.

Repeat shares take one extra tap compared with today. That's the cost of a single button.

**Stop sharing confirm** (opens over the options dialog):

- Title: "Stop sharing your watchlist?"
- Body: "The link will stop working for everyone who has it. If you share again, you'll get a new link."
- Desktop: "Cancel" and "Stop sharing" (destructive). Phone: the same two, side by side, Cancel on the left.
- Cancel returns to the options dialog, without saving a half-edited name.
- Confirming: `DELETE`, with both buttons disabled while it runs. On success, close both dialogs, set the known link and name to `null`, move focus to Share and announce "Stopped sharing" politely to screen readers. The next Share is a first share with the default name. On failure, show a short error in the confirm and change nothing.

**Dialogs in general:** use the existing `DialogPanel` (or whatever the filters dialog uses), with focus trapped, Escape to close and focus returned to Share. Disable Share while the watchlist is syncing, as today.

**Signing out** doesn't stop sharing.

## Known limits

- Viewers with the page already open keep seeing the old name and list until they reload. Same after stopping.
- Account data removal still has to delete share rows, as before.
- The name shows in link previews before anyone opens the link. Previews cached by messaging apps can keep showing an old name after a rename or stop.

## Out of scope

- The "Shared watchlists you've opened" section
- More than one active link per person, or link expiry
- Keeping old names or links after stopping
- Telling viewers a list was stopped rather than not found
- Showing the name anywhere other than the shared bar and page title

## Tests

- Name cleaning: trims, collapses whitespace, strips control characters, rejects over 40, empty becomes no attribute.
- `GET`: returns the name with the link; `null`s with no link.
- `POST`: stores the cleaned name on a new row; an existing link keeps its name; a row the index returns but `GetItem` can't find leads to a new link.
- `PATCH`: updates every row for the user, including duplicates; empty removes the attribute; `404` with no rows; never touches another user's row.
- `DELETE`: deletes every row including duplicates; `204` with none; `500` if one fails; never touches another user's row.
- Public route: includes `name` (or `null`) and still only the listed fields; a stopped link gives `404`.
- Shared bar: shows the name when there is one, the existing wording when not; a long name truncates.
- Metadata: title is the name, or "A shared watchlist".
- Share button with no link: opens the name dialog, defaulting to "&lt;first name&gt;'s watchlist", or empty with no `given_name`; Share posts the name and shares.
- Share button with a link: opens the options dialog; Copy link copies the full URL; a changed name is saved on close and an unchanged one isn't.
- Stop sharing: Cancel returns to options and changes nothing; confirming calls `DELETE`, closes both dialogs, returns focus to Share, and the next Share shows the name dialog with the default again.
- No Rename or Stop sharing control is rendered on the page itself.
- What to watch: existing tests pass, apart from any that assert on the Share button going straight to the share sheet when a link already exists.

## Checks by hand

- First share from an iPhone: name dialog, Share opens the share sheet (or "Tap to share" then the sheet). Open the link on a laptop: the bar shows the name, and so does the tab title.
- Rename on the phone, reload the laptop: new name.
- Second share from the iPhone: Share → Share link opens the share sheet.
- Stop sharing on the phone, reload the laptop: not-found page. Share again: name dialog with the default name, a different link that works, the old one still doesn't.
