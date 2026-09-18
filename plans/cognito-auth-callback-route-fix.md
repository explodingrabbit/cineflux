# Fix: Dedicated OAuth Callback Route for Cognito/Google Sign-In

## Root cause

`app/page.tsx` (`Home`) calls `redirect("/search")` synchronously in a Server
Component. Next.js executes this server-side and responds with an HTTP
redirect to a bare `/search` — no query string carried over — before the
client-side `AuthProvider` ever runs.

Since the app's OAuth `redirect_uri` was pointed at the site root
(`http://localhost:3000`), every returning sign-in landed on that same URL,
got immediately server-redirected to `/search` before `code`/`state` could
be read, and `react-oidc-context` never saw a callback to process. No error
was ever thrown because `signinRedirectCallback()` was never invoked in the
first place — the interaction state written to `localStorage` before
departure was simply abandoned each time, which is what we were seeing
accumulate.

**Fix:** give the OAuth flow its own route, separate from the homepage, so
the two redirects never collide.

## Current state (relevant to this fix)

- Cognito config (`authority`, `client_id`, `redirect_uri`) is currently
  **hardcoded** in the `Providers` config file — no `.env` values yet.
- `redirect_uri` is currently set to the site root.
- `AuthRedirectHandler` (the effect that reads `state.returnTo` and
  navigates on) is not yet wired into the tree.

---

## Phase 1 — New callback route

Create `app/auth/callback/page.tsx`:

```tsx
"use client";

import { useAuth } from "react-oidc-context";

export default function AuthCallbackPage() {
  const auth = useAuth();

  if (auth.error) {
    return <p>Sign-in failed: {auth.error.message}</p>;
  }

  return <p>Signing you in…</p>;
}
```

This route's only job is to exist as a stable, unambiguous place for
Cognito to hand control back to — it doesn't need to do anything itself
beyond rendering while `AuthProvider` processes the callback in the
background. No `redirect()` call anywhere in this route or its layout.

## Phase 2 — Move the returnTo-navigation effect here, not globally

Rather than mounting the returnTo-navigation effect app-wide (as originally
sketched), scope it to this route specifically — it only ever needs to
fire right after a callback completes, and keeping it local avoids any
chance of it firing or interfering elsewhere:

```tsx
"use client";

import { useEffect } from "react";
import { useAuth } from "react-oidc-context";
import { useRouter } from "next/navigation";

export default function AuthCallbackPage() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.isAuthenticated) {
      const { returnTo } = (auth.user?.state as { returnTo?: string }) ?? {};
      router.replace(returnTo ?? "/search");
    }
  }, [auth.isAuthenticated, auth.user, router]);

  if (auth.error) {
    return <p>Sign-in failed: {auth.error.message}</p>;
  }

  return <p>Signing you in…</p>;
}
```

Defaulting to `/search` when there's no stored `returnTo` keeps this
consistent with the homepage's existing behavior, without this route ever
needing to call `redirect()` itself.

## Phase 3 — Update the redirect_uri config value

Since there are no env vars yet, update the hardcoded value directly in the
`Providers` config:

```tsx
const cognitoAuthConfig = {
  authority: "...",       // unchanged
  client_id: "...",       // unchanged
  redirect_uri: "http://localhost:3000/auth/callback", // was site root
  response_type: "code",
  scope: "openid email profile",
  onSigninCallback: () => {
    window.history.replaceState({}, document.title, window.location.pathname);
  },
};
```

**Worth doing separately, not as part of this fix:** these values will need
to change again for production, and hardcoding means editing this file
directly per environment. Moving `authority`, `client_id`, and
`redirect_uri` into `NEXT_PUBLIC_*` env vars (as sketched in the original
integration plan) would remove that friction — flagging it here as a
sensible next step rather than folding it into this bug fix.

## Phase 4 — Update Cognito console

**App client → Login pages → Edit → Allowed callback URLs:**
- Add `http://localhost:3000/auth/callback`
- The old bare `http://localhost:3000` entry can be removed once the new
  one is confirmed working, or left in place harmlessly — nothing will
  route through it going forward either way.

## Phase 5 — Verify

1. Restart dev server (config file changed)
2. Clear stale `oidc.state.*` entries from `localStorage` (leftovers from
   every earlier failed attempt)
3. From `/search` (or wherever the sign-in button lives), click sign-in
4. Confirm the browser lands on `/auth/callback` with `?code=&state=` in
   the URL — check this before anything else happens
5. Confirm `auth.isAuthenticated` becomes `true` and the page navigates on
   to `/search` (or wherever the person came from, once `returnTo` is
   wired into the sign-in button per the earlier plan)

## Out of scope for this fix

- Moving Cognito config to environment variables (flagged above as a
  worthwhile follow-up, not required for this bug)
- Anything from the DynamoDB/watchlist migration plan — unaffected by this,
  picks back up once sign-in itself is confirmed working
