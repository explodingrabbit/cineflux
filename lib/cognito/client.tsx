"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { AuthProvider as OidcAuthProvider, useAuth as useOidcAuth } from "react-oidc-context";
import { InMemoryWebStorage, UserManager, UserManagerSettings, WebStorageStateStore } from "oidc-client-ts";
import { createStore } from "@/lib/createStore";

const redirectPath = '/auth/callback';
const logoutPath = '/auth/signed-out';

const POST_LOGOUT_RETURN_TO_KEY = 'cineflux:post-logout-return-to';
const FORCE_ACCOUNT_PICKER_KEY = 'cineflux:force-account-picker';

// Cognito's hosted-UI logout is a bare cross-origin redirect with no OIDC
// state round-trip, so the return destination can't ride along the way it
// does for sign-in — stash it here before redirecting away, then read it
// back on the fixed, pre-registered logoutUri page once Cognito sends the
// browser back.
export function saveLogoutReturnTo(url: string): void {
    try {
        window.sessionStorage.setItem(POST_LOGOUT_RETURN_TO_KEY, url);
    } catch {
        // private mode / storage unavailable — falls back to the default landing page
    }
}

export function consumeLogoutReturnTo(): string | null {
    try {
        const url = window.sessionStorage.getItem(POST_LOGOUT_RETURN_TO_KEY);
        window.sessionStorage.removeItem(POST_LOGOUT_RETURN_TO_KEY);
        return url;
    } catch {
        return null;
    }
}

// URL-only escape hatch (/auth/logout?switchAccount=1) for the rare
// deliberate account switch — not surfaced anywhere in the UI. Forcing
// Google's account chooser on every sign-in would be friction the vast
// majority of (single-account) users never need, so it's only requested for
// the one sign-in right after this logout, then forgotten.
export function saveForceAccountPicker(): void {
    try {
        window.sessionStorage.setItem(FORCE_ACCOUNT_PICKER_KEY, '1');
    } catch {
        // private mode / storage unavailable — falls back to default (silent) sign-in
    }
}

export function consumeForceAccountPicker(): boolean {
    try {
        const value = window.sessionStorage.getItem(FORCE_ACCOUNT_PICKER_KEY);
        window.sessionStorage.removeItem(FORCE_ACCOUNT_PICKER_KEY);
        return value === '1';
    } catch {
        return false;
    }
}

// Generic hook for app-specific cleanup that must run on every sign-out,
// regardless of which UI entry point triggers it — this module stays
// auth-only and never needs to know what a listener actually does (e.g. the
// watchlist module registers its own clear-on-sign-out via this, rather than
// this module importing the watchlist domain directly).
const signOutListeners = new Set<() => void>();

export function onSignOut(listener: () => void): () => void {
    signOutListeners.add(listener);
    return () => signOutListeners.delete(listener);
}

const origin = typeof window !== "undefined" ? window.location.origin : "";

const userManagerSettings = {
    authority: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_91F42CEZo",
    client_id: "26i590dur4cjmq2ak3dbbtapf",

    redirect_uri: origin + redirectPath,
    response_type: "code",
    scope: "email openid phone profile",
    // Default oidc-client-ts store is sessionStorage, which isn't shared
    // across tabs — a signed-in session wouldn't be detected in a new tab.
    // This module is evaluated during SSR (client components still render
    // server-side for the initial HTML), so window isn't always defined here.
    userStore: new WebStorageStateStore({
        store: typeof window !== "undefined" ? window.localStorage : new InMemoryWebStorage(),
    }),
} satisfies UserManagerSettings;

const onSigninCallback = () => {
    window.history.replaceState({}, document.title, window.location.pathname);
};

// Handed to the provider rather than left for it to build, so sign-in can
// call signinPopup on it directly: the provider's own signinPopup swallows
// the error and resolves null, which can't tell a closed popup from a
// blocked one. The provider still sees the signed-in user through the
// manager's events. Browser only: the server render gets the settings.
let userManager: UserManager | undefined;
const getUserManager = () => (userManager ??= new UserManager(userManagerSettings));

export type SignInOutcome = 'signedIn' | 'cancelled' | 'failed';

const signingInStore = createStore(false);

export const useIsSigningIn = () => signingInStore.useValue();

export const __resetSignInForTests = () => {
    signingInStore.reset();
    userManager = undefined;
};

// Must run straight from a click, with nothing awaited first, or browsers
// block the popup. A call while a popup is already open opens nothing and
// resolves 'ignored'.
export function signIn(): Promise<SignInOutcome | 'ignored'> {
    if (signingInStore.get()) return Promise.resolve('ignored');
    signingInStore.set(true);
    const extraQueryParams: Record<string, string> = { identity_provider: "Google" };
    if (consumeForceAccountPicker()) extraQueryParams.prompt = "select_account";
    return getUserManager()
        .signinPopup({ extraQueryParams })
        .then(
            (): SignInOutcome => 'signedIn',
            (error: unknown): SignInOutcome => {
                if (error instanceof Error && error.message === "Popup closed by user") return 'cancelled';
                console.info('[auth] sign-in failed:', error);
                return 'failed';
            }
        )
        .finally(() => signingInStore.set(false));
}

// Cognito access tokens are short-lived (about an hour), and
// automaticSilentRenew (on by default) only renews one while the tab stays
// open — it has nothing to do for a session that's already expired by the
// time the page loads, which is the common case after being away a while.
// The stored refresh token typically outlives the access token by weeks, so
// one silent attempt on load quietly picks it back up — no popup, no
// redirect — rather than making a returning user sign in again. Only
// attempted when a stored session actually exists (auth.user is set even
// once expired — see the reducer in react-oidc-context) so a never-signed-in
// visitor never triggers a doomed silent request.
//
// Until that attempt settles, a stored session is still being restored: see
// isRestoring below.
let hasSilentSigninSettled = false;
const silentSigninListeners = new Set<() => void>();

const settleSilentSignin = () => {
    hasSilentSigninSettled = true;
    silentSigninListeners.forEach(listener => listener());
};

const subscribeToSilentSignin = (listener: () => void) => {
    silentSigninListeners.add(listener);
    return () => silentSigninListeners.delete(listener);
};

const useHasSilentSigninSettled = () =>
    useSyncExternalStore(subscribeToSilentSignin, () => hasSilentSigninSettled, () => false);

export const __resetSilentSigninForTests = () => {
    hasSilentSigninSettled = false;
    silentSigninListeners.clear();
};

const SilentSigninOnLoad = () => {
    const auth = useOidcAuth();
    const hasTriedSignin = useRef(false);

    useEffect(() => {
        if (hasTriedSignin.current) return;
        if (auth.isLoading || auth.activeNavigator || auth.isAuthenticated || !auth.user) return;

        hasTriedSignin.current = true;
        auth.signinSilent()
            .then(user => {
                if (user) console.info('[auth] silent sign-in succeeded');
            })
            .catch(error => {
                // No usable refresh token (revoked or itself expired) — same
                // as being signed out today; the user just signs in again.
                console.info('[auth] silent sign-in failed:', error);
            })
            .finally(settleSilentSignin);
    }, [auth]);

    return null;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const content = (
        <>
            <SilentSigninOnLoad />
            {children}
        </>
    );
    if (typeof window === "undefined") {
        return <OidcAuthProvider {...userManagerSettings} onSigninCallback={onSigninCallback}>{content}</OidcAuthProvider>;
    }
    return <OidcAuthProvider userManager={getUserManager()} onSigninCallback={onSigninCallback}>{content}</OidcAuthProvider>;
};

const signOutRedirect = () => {
    const clientId = userManagerSettings.client_id;
    const logoutUri = window.location.origin + logoutPath;
    const cognitoDomain = "https://ap-southeast-291f42cezo.auth.ap-southeast-2.amazoncognito.com";
    window.location.href = `${cognitoDomain}/logout?client_id=${clientId}&logout_uri=${encodeURIComponent(logoutUri)}`;
};

export const useAuth = () => {
    const auth = useOidcAuth();
    const hasSilentSigninSettled = useHasSilentSigninSettled();
    // A stored session is still being read, or renewed after expiring while
    // the page was closed. A request sent meanwhile goes out signed out, or
    // with an expired token the server rejects.
    const isRestoring = auth.isLoading
        || auth.activeNavigator === 'signinSilent'
        || (!!auth.user && !auth.isAuthenticated && !hasSilentSigninSettled);

    const result = useMemo(() => {
        return {
            ...auth,
            isRestoring,
            signOut: async (returnTo: string = window.location.href) => {
                saveLogoutReturnTo(returnTo);
                // Clears the locally cached user without navigating —
                // auth.signoutRedirect() would try (and fail) to use a
                // standards-based end_session_endpoint Cognito doesn't
                // cleanly provide, so signOutRedirect() below does that
                // part manually instead.
                await auth.removeUser();
                // Only once sign-out has actually happened — firing these
                // first and having removeUser() then fail would mean app
                // data (e.g. the watchlist) got wiped for a sign-out that
                // never actually completed.
                signOutListeners.forEach(listener => listener());
                signOutRedirect();
            },
        };
    }, [auth, isRestoring]);

    return result;
};

export type AccountStatus = 'restoring' | 'signedOut' | 'signedIn';

export function useAccountStatus(): AccountStatus {
    const auth = useAuth();
    if (auth.isRestoring) return 'restoring';
    if (auth.isAuthenticated) return 'signedIn';
    return 'signedOut';
}