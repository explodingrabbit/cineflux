# Sign-in button, account menu and sign-in prompts — Claude Code handoff

Follows the shared watchlist, share options and upvotes work, which is built. Don't change those plans. Where this plan and the code disagree, the code wins: check file and function names first, and say so if something differs materially. This plan was written against a synced copy of the repo that predates the Share button and upvotes, so names for those come from their plans, not the code.

Design reference: https://claude.ai/artifact/W87fXLHire8VZG5iNKXkp2, the **"Chosen design"** page. Lo-fi, so the app's components win on spacing, type and icons. Ignore the "Explorations" page. Dashed blue outlines mark what's new and aren't part of the design. The dashed "G" stands for the existing Phosphor `GoogleLogo` icon.

Per `AGENTS.md`: one branch (`sign-in-visibility`), one commit per numbered step, each leaving the app shippable.

## Where the code differs (adapted before building)

- **Popup outcomes.** `react-oidc-context`'s `signinPopup` catches every error and resolves `null`, so its result can't tell a closed popup from a blocked one, and reading `auth.error` afterwards races the re-render. Instead, `AuthProvider` hands the library its own `UserManager`, and the sign-in function calls that `UserManager`'s `signinPopup` directly: it rejects with `Popup closed by user` (cancelled) or anything else (failed). The library still picks up the new user from the `UserManager`'s events. Calling it directly never sets `activeNavigator` or `isLoading`, so the popup no longer looks like `restoring`. `useAuth()`'s own `signinPopup` wrapper goes, and the force-account-picker flag moves into the sign-in function.
- **Ignored second call.** A second call while a popup is open resolves `'ignored'` rather than one of the three outcomes, so callers can tell it apart and do nothing.
- **Popover.** No anchored panel in the app uses the native `popover` attribute; `SortMenu` renders conditionally and closes on an outside `pointerdown`. The account popover follows that.
- **Sync results.** `syncWatchlistOnSignIn` returns nothing, and a second call for an already-synced token returns at once. It now returns `Promise<boolean>`: a call for a token already syncing or synced shares that result, and `{ force: true }` runs it again. The last result is kept in a `lastSyncStore` beside `syncingStore`.
- **Upvotes signed out.** `WatchlistGrid` drops its static indicator path, and `UpvoteToggle` its static mode, since nothing else uses them. `UpvotesState.canUpvote` goes too. A page wraps `useUpvotes` in a sign-in-aware hook whose `toggleUpvote` prompts when signed out, and renders the prompt.
- **Mobile header.** The mobile action bar is built (`plans/mobile-action-bar-plan.md`, not `claude/`). On phones `.actions` is hidden outright, and `HeaderActionButton` doesn't hide its own label. `FilmHistoryStrip` sets `--actions-clear-width: 0px` there rather than `--actions-width`.
- **Prompt buttons on mobile.** `DialogActions` gives every button an equal share on a phone, including in the Stop sharing confirm. The prompt's "Not now at natural width, Google filling the rest" needs its own row styles.

## Goal

Make it obvious whether you're signed in and where to sign in. Today both only show in the Watchlist panel's footer, and there's no sign-out control anywhere in the UI.

1. A sign-in button in the header that becomes an account button, on desktop and mobile.
2. Share and upvote controls that show when signed out, and ask you to sign in when used.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Where the button goes | Header, far right, on every page and at every width | One consistent place. In the mobile action bar it would be a fourth item, cramping "What to watch?" for something most people use once |
| Signed out | A text pill, "Sign in", at every width | A person icon doesn't say which state you're in |
| Signed in | A 36px circle with your initial, opening a small menu | Compact, so it gives space back to the history strip |
| Colour | Neutral, never orange | Orange marks saved films and choices |
| Clicking "Sign in" | Opens a small popover holding the "Continue with Google" button. The header button never starts Google sign-in itself | Google sign-in needs its own button, with Google's label and logo. It also leaves room for other methods later |
| Google button | The panel footer's existing "Continue with Google" button, with its Google icon, reused everywhere sign-in starts | One look for the same action |
| Watchlist panel footer | No change: its wording, position and button stay | It works, and explains the benefit in context |
| Share and upvote when signed out | Shown exactly as when signed in, with no lock icon or dimming. Using one opens a sign-in prompt | People can discover them. **Replaces** "not rendered when signed out" in the shared watchlist and upvotes plans |
| After signing in from a prompt | Carry on with what they were doing | Nobody should have to click twice |

## 1. Shared auth state and sign-in

**One hook for UI state**, e.g. `useAccountStatus()` beside the auth client, returning `'restoring' | 'signedOut' | 'signedIn'`:

- `restoring`: `useAuth().isRestoring`, which already covers auth loading on page load and an expired session waiting on `SilentSigninOnLoad`'s attempt, including the moment before that attempt starts. Once the attempt fails, it's `signedOut`.
- **While the sign-in popup is open, stay on `signedOut`.** Calling the `UserManager` directly (above) never sets `isLoading` or `activeNavigator`, so this holds by itself.

**One sign-in function**, moved out of `WatchlistPanel`'s `handleSignIn` and used by the panel, the header popover and the prompt:

- Calls the `UserManager`'s `signinPopup({ extraQueryParams: { identity_provider: 'Google' } })` directly in the click handler, adding `prompt: 'select_account'` once after `/auth/logout?switchAccount=1`. Nothing may be awaited first, or browsers block the popup.
- Returns `'signedIn' | 'cancelled' | 'failed'`. Closing the popup is `cancelled`, and shows no error. A blocked popup is `failed`.
- Ignores a second call while a popup is open, resolving `'ignored'`. Whether a popup is open is a module-level store, so every Google button disables together.

**One Google button**, `components/GoogleSignInButton.tsx`, which calls that function. Move the panel footer's existing button into it as it is: the app's `Button` with `commit`, Phosphor's `GoogleLogo` and the label "Continue with Google". Let callers set the size and full width. It's disabled while the popup is open.

The panel footer uses it too, and looks the same as before.

## 2. Header button and account menu

New `components/AccountButton.tsx`, rendered last in `FilmHeaderBar`'s `.actions`. `--actions-width` is already measured from `.actions`, so the history strip adjusts by itself on desktop.

| State | Shows |
|---|---|
| `restoring` | A blank 36px circle, not focusable, hidden from screen readers. The server render uses this too |
| `signedOut` | "Sign in", styled like `HeaderActionButton` but with a transparent background and a lighter border |
| `signedIn` | A 36px circle with one letter: the first of `given_name` if the ID token has it, otherwise of the email. Label: "Account, ben@example.com" |

- "Sign in" must stay a text pill at every width.
- The hit area is at least 44px tall on touch, even though the button is drawn at 36px.

**One popover, two contents.** It opens under the button, right-aligned, about 288px wide, and is the same on mobile. Rendered while open, as `SortMenu` is. It closes on Escape, on an outside click and on navigation. Focus returns to the button on Escape, and on an outside click when focus was inside the popover. The button has `aria-expanded`.

**Signed out:**

1. Title: "Sign in".
2. "Keep your watchlist on all your devices."
3. The Google button.

- **Cancelled:** the popover stays open, with no error.
- **Failed:** it stays open and shows "Couldn't sign you in. Try again." above the Google button, announced politely.
- **Signed in:** it closes and doesn't switch to the account menu. Focus goes to the new account circle.

**Signed in**, the account menu:

1. "Signed in as", then the email, truncated with an ellipsis if long.
2. Sync status: "Syncing…", "24 films synced", or "Couldn't sync your watchlist." Count films as the panel footer does.
3. "Sign out", with "Your watchlist stays in your account. It will be cleared from this browser." below it.

The email and buttons are plain content, so don't use `role="menu"`.

## 3. Safe sign-out

Signing out clears the local watchlist, and sync failures are silent today. With a visible Sign out button, someone could lose films that never reached their account. So "Sign out" does this:

1. Run the watchlist sync once more, with `syncWatchlistOnSignIn(token, { force: true })`. Disable the button and show "Signing out…" while it runs.
2. If it succeeds, call `auth.signOut()`, which returns to the current page.
3. If it fails, open the existing `ConfirmDialog`:
   - Title: "Sign out without syncing?"
   - Body: "Your latest changes couldn't be saved to your account. Signing out will remove them from this browser."
   - Buttons: "Cancel" and "Sign out" (destructive). On mobile they're side by side, Cancel on the left.

Have the sync report success or failure, and keep the last result in a store next to `syncingStore`, so the menu can show "Couldn't sync your watchlist." The panel footer doesn't use it in this work.

`/auth/logout` keeps working as it does now, including `?switchAccount=1`.

## 4. Sign-in prompt

New `components/SignInPromptDialog.tsx`, using `DialogPanel` at its `compact` size: a centred dialog on desktop, a bottom sheet on mobile. It takes a title, one line of text and what to do after sign-in.

| Opened from | Title | Text |
|---|---|---|
| Share | Sign in to share your watchlist | Sharing uses your account, so the link stays up to date as your list changes. |
| Upvote, What to watch | Sign in to upvote | Upvotes are saved to your account. |
| Upvote, shared page | Sign in to upvote | Your upvote will count on *Sam's watchlist*. (No name: "on this watchlist.") |

- One main button, the shared Google button.
- On desktop the Google button fills the dialog's width, with only the close button as a way out.
- On mobile, "Not now" sits beside it: "Not now" on the left at its natural width, the Google button on the right filling the rest. The row has its own styles rather than `DialogActions`, which splits a phone's row equally. If a very narrow screen can't fit both labels on one line, they wrap, with the Google button on top.
- **Popup open:** the button is disabled.
- **Cancelled:** the prompt stays open, with no error.
- **Failed:** it stays open and shows "Couldn't sign you in. Try again." above the button, announced politely.
- **Signed in:** it closes, and the action carries on (step 5).
- **Dismissed:** the pending action is forgotten, and focus returns to the control that opened it.

Keep the pending action in memory only. Drop it if the prompt closes or the page changes, so it can never run later by surprise.

The gate lives in one hook, `useSignInGate()`: given an action that takes an access token and the prompt's wording, it runs the action at once when signed in, holds it while `restoring`, and otherwise opens the prompt. After a `signedIn` outcome it runs the action once the new access token has rendered, since the popup resolves before React has. A request can give a separate `afterSignIn` for that case, used to set rather than toggle an upvote and to wait for the sync before Share; a press held while `restoring` runs the ordinary action once restored.

## 5. Share and upvotes when signed out

**While `restoring`**, show both controls but don't open the prompt, since the person may well be signed in. Hold the click until the state settles, then either act or prompt.

**Share**

- Shown signed in or out. Any other conditions for showing it stay as they are.
- Signed out, it opens the prompt.
- After sign-in, wait for the watchlist sync to finish and for the share `GET` to return, then open the right dialog: the options dialog if the account already has a link, otherwise the name dialog. **Never create a link without the name dialog.**

**Upvotes**, on What to watch and the shared page

- Signed out, render the same button as signed in, with the same hover, focus and touch behaviour. It replaces the static indicator. `aria-pressed` is `false`, and counts show as they do now.
- Clicking it opens the prompt. Don't change the count until they've signed in.
- After sign-in, **set the upvote rather than toggling it**. The account may already have upvoted that film, and a toggle would remove it. `PUT` is idempotent, so give `useUpvotes` an explicit `addUpvote`, alongside `toggleUpvote`.
- Signing in also triggers a refetch. SWR drops a load that started before a `mutate` on the same key, so the optimistic set protects the new upvote; once the `PUT` returns, reload the list so the other films' counts aren't left at the dropped load's stand-ins.
- On What to watch, wait for the watchlist sync first. If the film turns out to be watched or removed on the account, skip the upvote.
- If the `PUT` fails, use the existing rollback and error.

The server routes don't change: they still return `401` when signed out.

## 6. Mobile header

Depends on `plans/mobile-action-bar-plan.md`, which is built.

- `.actions` is hidden on mobile. Show it again, holding only the account button: hide the other header buttons on mobile instead. `FilmHistoryStrip`'s `--actions-clear-width` must be the measured width there, not the fixed 0 it uses now, with a fallback of the restoring circle's width before hydration. Don't edit that plan.

An open Search or Watchlist sheet covers the header, account button included. That's fine: the Watchlist sheet has its own footer prompt.

Until this step, keep the account button hidden at 768px and below, so steps 2 to 5 can ship first.

## Out of scope

- Any change to how the Watchlist panel footer looks or reads
- Restyling the Google button to match Google's branding guidelines. Left for later; the shared component makes it one change
- A "Sign in" link on the first-visit page or in the site footer
- Prompting after a number of films are added
- Google profile photos
- An account or settings page, or account deletion
- Other sign-in methods
- Restyling the `/auth/callback` error page
- New touch behaviour for hover controls

## Tests

- `useAccountStatus`: `restoring` on load, and with an expired user before the silent attempt; `signedOut` once that fails, and while a popup is open; `signedIn` with a valid user.
- Sign-in function: resolves to each of the three outcomes; a second call while one is open opens nothing and resolves `'ignored'`.
- Account button: renders each state; the initial comes from `given_name`, then the email; "Sign in" is still visible at mobile width.
- Sign-in popover: "Sign in" opens it without calling `signinPopup`; its Google button does; cancelling shows no error; a failure does; success closes it and focuses the account circle.
- Account menu: each sync status; Escape and outside clicks close it; focus returns to the circle.
- Sign-out: syncs first even if this token has already synced; a failed sync asks before signing out; Cancel keeps the local watchlist.
- Prompt: cancelling the popup shows no error; a failure does; dismissing drops the pending action and returns focus.
- Share, signed out: opens the prompt; then the name dialog with no link, or the options dialog with one. No `POST` without the name dialog.
- Upvote, signed out: no request before sign-in; `PUT` after it; a film already upvoted on the account stays upvoted; a refetch can't undo it.
- Clicking Share or upvote while `restoring` acts normally once the session is restored.
- Watchlist panel: existing tests pass unchanged. Update tests asserting that Share or the upvote button isn't rendered when signed out.

## Checks by hand

- [ ] Reload while signed in, and again after more than an hour away: "Sign in" never flashes.
- [ ] Sign in from the header, from the panel footer and from each prompt. All of them update the header.
- [ ] The Google button matches in the header popover, the panel footer and the prompt, and the footer looks unchanged.
- [ ] Close the Google popup without signing in: no error, and the popover or prompt is still there.
- [ ] Block popups for the site: the error shows.
- [ ] Safari on iPhone: the Google popup opens from the header popover, the panel and the prompt.
- [ ] Open a shared link in a private window, upvote a film and sign in: the upvote is there and still there after a reload.
- [ ] Repeat with an account that had already upvoted that film: it stays upvoted.
- [ ] Add a film, go offline and sign out: the confirm appears, and Cancel keeps the film.
- [ ] History strip: the current film and scroll arrow clear the button in all three states, at desktop and phone widths.
- [ ] Keyboard only: sign in, open the menu, sign out.
