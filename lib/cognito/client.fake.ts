import type { AccountStatus, SignInOutcome } from './client';

type FakeAuth = { isAuthenticated?: boolean; isLoading?: boolean; isRestoring?: boolean };

// A stand-in for the auth client module, for a test's vi.mock. Reads the
// test's own auth object on every call, so a test can change it between
// renders; signing in never succeeds unless the test says so.
export function fakeAuthClient<A extends FakeAuth>(
	auth: A,
	signIn: () => Promise<SignInOutcome | 'ignored'> = () => Promise.resolve('cancelled')
) {
	const useAccountStatus = (): AccountStatus => {
		if (auth.isRestoring || auth.isLoading) return 'restoring';
		if (auth.isAuthenticated) return 'signedIn';
		return 'signedOut';
	};
	return {
		useAuth: () => auth,
		useAccountStatus,
		useIsSigningIn: () => false,
		signIn,
		onSignOut: () => () => {},
	};
}
