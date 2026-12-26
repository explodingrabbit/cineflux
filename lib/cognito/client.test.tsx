import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { __resetSignInForTests, __resetSilentSigninForTests, AuthProvider, signIn, useAccountStatus, useAuth, useIsSigningIn } from './client';

const oidc = vi.hoisted(() => ({
	state: {} as {
		isLoading: boolean;
		isAuthenticated: boolean;
		activeNavigator?: string;
		user: { expired: boolean } | null;
		signinSilent: () => Promise<unknown>;
	},
}));

const popup = vi.hoisted(() => ({ signinPopup: vi.fn<(args: unknown) => Promise<unknown>>() }));

vi.mock('oidc-client-ts', async importOriginal => ({
	...await importOriginal<typeof import('oidc-client-ts')>(),
	UserManager: class {
		signinPopup = popup.signinPopup;
	},
}));

vi.mock('react-oidc-context', () => ({
	AuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useAuth: () => oidc.state,
}));

const Probe = () => <span>{useAuth().isRestoring ? 'restoring' : 'settled'}</span>;

const renderProbe = () => render(<AuthProvider><Probe /></AuthProvider>);
const probe = () => screen.getByText(/restoring|settled/).textContent;

beforeEach(() => {
	__resetSilentSigninForTests();
	__resetSignInForTests();
	popup.signinPopup.mockReset();
	window.sessionStorage.clear();
	oidc.state = {
		isLoading: false,
		isAuthenticated: false,
		user: null,
		signinSilent: vi.fn(() => new Promise(() => {})),
	};
	vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('useAuth isRestoring', () => {
	it('is restoring while the stored session is read', () => {
		oidc.state.isLoading = true;
		renderProbe();
		expect(probe()).toBe('restoring');
	});

	it('is not restoring with no stored session, or a live one', () => {
		const { unmount } = renderProbe();
		expect(probe()).toBe('settled');
		unmount();

		oidc.state.isAuthenticated = true;
		oidc.state.user = { expired: false };
		renderProbe();
		expect(probe()).toBe('settled');
	});

	it('is restoring an expired session until the silent sign-in fails', async () => {
		let fail!: (error: Error) => void;
		oidc.state.user = { expired: true };
		oidc.state.signinSilent = vi.fn(() => new Promise((_, reject) => {
			fail = reject;
		}));
		renderProbe();
		expect(probe()).toBe('restoring');
		expect(oidc.state.signinSilent).toHaveBeenCalledTimes(1);

		await act(async () => fail(new Error('No refresh token')));
		expect(probe()).toBe('settled');
	});

	it('is restoring during a silent sign-in, but not a sign-in popup', () => {
		oidc.state.isAuthenticated = true;
		oidc.state.user = { expired: false };
		oidc.state.activeNavigator = 'signinSilent';
		const { unmount } = renderProbe();
		expect(probe()).toBe('restoring');
		unmount();

		oidc.state.activeNavigator = 'signinPopup';
		renderProbe();
		expect(probe()).toBe('settled');
	});
});

const StatusProbe = () => <span data-testid="status">{useAccountStatus()}</span>;
const status = () => screen.getByTestId('status').textContent;

describe('useAccountStatus', () => {
	it('is restoring on load', () => {
		oidc.state.isLoading = true;
		render(<AuthProvider><StatusProbe /></AuthProvider>);
		expect(status()).toBe('restoring');
	});

	it('is restoring an expired session until the silent sign-in fails, then signed out', async () => {
		let fail!: (error: Error) => void;
		oidc.state.user = { expired: true };
		oidc.state.signinSilent = vi.fn(() => new Promise((_, reject) => {
			fail = reject;
		}));
		render(<AuthProvider><StatusProbe /></AuthProvider>);
		expect(status()).toBe('restoring');

		await act(async () => fail(new Error('No refresh token')));
		expect(status()).toBe('signedOut');
	});

	it('is signed in with a live session', () => {
		oidc.state.isAuthenticated = true;
		oidc.state.user = { expired: false };
		render(<AuthProvider><StatusProbe /></AuthProvider>);
		expect(status()).toBe('signedIn');
	});

	it('stays signed out while a sign-in popup is open', () => {
		popup.signinPopup.mockReturnValue(new Promise(() => {}));
		const SigningInProbe = () => <span data-testid="signing-in">{String(useIsSigningIn())}</span>;
		render(<AuthProvider><StatusProbe /><SigningInProbe /></AuthProvider>);

		act(() => {
			signIn();
		});

		expect(screen.getByTestId('signing-in').textContent).toBe('true');
		expect(status()).toBe('signedOut');
	});
});

describe('signIn', () => {
	it('opens Google sign-in and resolves signedIn', async () => {
		popup.signinPopup.mockResolvedValue({ expired: false });

		await expect(signIn()).resolves.toBe('signedIn');
		expect(popup.signinPopup).toHaveBeenCalledWith({ extraQueryParams: { identity_provider: 'Google' } });
	});

	it('resolves cancelled when the popup is closed', async () => {
		popup.signinPopup.mockRejectedValue(new Error('Popup closed by user'));

		await expect(signIn()).resolves.toBe('cancelled');
	});

	it('resolves failed when the popup is blocked or anything else goes wrong', async () => {
		popup.signinPopup.mockRejectedValueOnce(new Error('Popup blocked by user'));
		await expect(signIn()).resolves.toBe('failed');

		popup.signinPopup.mockRejectedValueOnce(new Error('invalid_grant'));
		await expect(signIn()).resolves.toBe('failed');
	});

	it('ignores a second call while a popup is open', async () => {
		let finish!: (user: unknown) => void;
		popup.signinPopup.mockReturnValue(new Promise(resolve => {
			finish = resolve;
		}));

		const first = signIn();
		await expect(signIn()).resolves.toBe('ignored');
		expect(popup.signinPopup).toHaveBeenCalledTimes(1);

		finish({ expired: false });
		await expect(first).resolves.toBe('signedIn');
	});

	it('asks for the account picker once after a deliberate account switch', async () => {
		popup.signinPopup.mockResolvedValue({ expired: false });
		window.sessionStorage.setItem('cineflux:force-account-picker', '1');

		await signIn();
		await signIn();

		expect(popup.signinPopup.mock.calls.map(([args]) => args)).toEqual([
			{ extraQueryParams: { identity_provider: 'Google', prompt: 'select_account' } },
			{ extraQueryParams: { identity_provider: 'Google' } },
		]);
	});
});
