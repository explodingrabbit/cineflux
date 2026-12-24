import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { __resetSilentSigninForTests, AuthProvider, useAuth } from './client';

const oidc = vi.hoisted(() => ({
	state: {} as {
		isLoading: boolean;
		isAuthenticated: boolean;
		activeNavigator?: string;
		user: { expired: boolean } | null;
		signinSilent: () => Promise<unknown>;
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
