# Local storage: stop film caches blocking the watchlist — Claude Code handoff

This plan is based on reading the repo on 17 Dec 2026, not on running it. Check the names and behaviour described here first. If something differs materially, say so and adapt rather than forcing the plan.

Per `AGENTS.md`: one branch (`local-storage-limits`), one commit per numbered step. Commit only; don't merge. It doesn't depend on the shared watchlist work, and can go before or after it.

## The problem

Browsers allow a site about 5MB of local storage in total. Cineflux keeps two very different kinds of data in it:

| Key | What it is | Safe to delete? |
|---|---|---|
| `cineflux:film-paths:<id>` | Theme suggestions, one per film opened | Yes |
| `cineflux:film-lineage:<id>` | Lineage results | Yes |
| `cineflux:film-people:<id>` | People results | Yes |
| `cineflux:film-recommendations:<id>` | TMDB recommendations | Yes |
| `cineflux:watchlist` | The watchlist. **The only copy for signed-out users** | **No** |
| `cineflux:film-history-v3` | Recently viewed, capped at 300 | **No** |
| `cineflux:watchlist-*-filter`, `cineflux:watchlist-provider-enabled` | Saved filters | **No** |
| `cineflux:watchlist-suggestions` | Today's suggestions row, kept so it doesn't change during the day | **No** |
| Anything else, including the sign-in session | Not ours, or needed | **No** |

The four film caches grow with every film opened, and nothing deletes them. Entries that are expired or from an old version are ignored when read, but stay in storage unless that same film is opened again.

Once storage is full:

- `createPersistedStore` in `lib/createStore.ts` catches the error and carries on in memory. Everything looks fine until a reload, when the watchlist goes back to the last version that saved. Signed out, anything since then is lost with no warning.
- The sign-in session is also kept in local storage, so signing in or staying signed in could fail too.

## The fix

Treat the four film caches as disposable, and everything else as precious. Deleting them costs little: themes and lineage are also cached on the server, so refetching them shouldn't trigger new AI calls, and the other two come from TMDB.

## 1. Clear the film caches when an important save fails

In `lib/cache/browser.ts`, add `clearFilmCaches()`. It deletes every entry of the four film caches and returns whether it deleted anything.

- **Match the four prefixes exactly, including the colon after each.** Never match on `cineflux:` alone.
- Collect the matching keys first, then delete them. Deleting while looping over `localStorage` by index skips entries.
- It must not throw, even if storage is unavailable.

In `lib/createStore.ts`, change `writeStored`:

1. Try the write, as now.
2. If it fails, call `clearFilmCaches()`. If that deleted something, try the write **once** more.
3. If it still fails, carry on in memory as now, with a `console.warn` naming the key.

React to any write error, not only `QuotaExceededError`, because browsers report a full store differently. When storage is blocked altogether there's nothing to delete, so there's no retry.

This covers the watchlist, history and saved filters, since they all use `createPersistedStore`. A film cache write that fails should still just be skipped, as it is today.

**Tests**

- A write that fails once and then succeeds: the value is saved, and the film caches are gone.
- Every key marked "No" in the table survives, along with an unrelated key such as `oidc.user:test`.
- A write that always fails: no throw, the value is still right in memory, and there are exactly two attempts if there were film caches or one if there weren't.

## 2. Record when theme and people entries were saved

Lineage and recommendations entries already store `fetchedAt`. Themes and people don't, so step 3 can't tell how old they are.

- **Both:** store `fetchedAt` on write, using the same `now` parameter the other two have.
- **Themes:** no expiry. They're AI output, and the version number already controls them. An entry without `fetchedAt` must still be readable.
- **People:** expire after 30 days using the existing `TMDB_TTL_MS`, and treat an entry with no `fetchedAt` as a miss, as lineage does. The comment above that constant says anything holding plain TMDB data must expire, and people results are TMDB data, so this looks like an oversight.

Don't bump either cache version.

**Tests:** a fresh people entry is returned; one older than 30 days or with no `fetchedAt` is a miss; a theme entry with no `fetchedAt` is still returned.

## 3. Tidy up once per page load

Step 1 rescues a failed save. This step stops storage filling up in the first place, which also protects the sign-in session, since that isn't saved through our code.

In `lib/cache/browser.ts`, add `sweepFilmCaches()`. Looking only at the four film caches, it:

1. Deletes entries that are malformed, from a different version, or past their expiry.
2. If what's left is over the budget, deletes the oldest by `fetchedAt` until it's under. Entries with no `fetchedAt` count as oldest.

- **Budget:** 2 million characters across the four caches, counting keys and values. That leaves more than half the space for everything else. Make it a named constant.
- Use the same version and expiry rules as the read functions, sharing the check rather than copying it.
- It must not throw.

Run it once per page load, in the browser only, when the page is idle. Use `requestIdleCallback` where it exists and a short `setTimeout` where it doesn't. A small component that renders nothing, mounted in the root layout, is enough. It mustn't delay the first render.

**Tests**

- Expired, old-version and malformed entries go; current ones stay.
- Over budget: the oldest go first, and it stops once it's under.
- Under budget with nothing expired: nothing is deleted.
- Every key marked "No" in the table survives.

## Checks by hand

Use a private window on the local dev server, signed out, so nothing real is affected.

- [ ] **Full storage.** Add two films to the watchlist, then fill storage with fake cache entries by running this in the console:

  ```js
  for (const size of [50_000, 1_000, 10]) {
    try {
      for (let i = 0; ; i++) localStorage.setItem(`cineflux:film-paths:fill-${size}-${i}`, 'x'.repeat(size));
    } catch {}
  }
  ```

  Without reloading, add a third film. Then reload: all three are there, and the `fill-` entries are gone. On `main`, the third film disappears.
- [ ] **Tidy-up.** Run the snippet again and reload: the `fill-` entries are gone shortly after the page loads.
- [ ] **Everyday use.** Open a few films, set some filters, then reload: the watchlist, filters, recently viewed strip and suggestions row are unchanged, and revisited films still load their themes from the cache.
- [ ] `yarn tsc --noEmit`, `yarn lint` and `yarn test` pass. Don't run `next build` while the dev server is up.

## Out of scope

- Moving anything to IndexedDB. It has far more room, but reads aren't immediate, which would mean reworking how the watchlist loads
- Making watchlist entries smaller, or deleting removed films. Removed films are kept on purpose, so old copies can't bring them back
- A message to the user when saving still fails after clearing the caches. That would need the watchlist alone to be close to 5MB
- The server-side caches
