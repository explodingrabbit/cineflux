import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AccountStatus, SignInOutcome } from '@/lib/cognito/client';
import AccountButton from './AccountButton';

type TestUser = { profile: { email?: string; given_name?: string } };

const auth = vi.hoisted(() => ({
	status: 'signedOut' as AccountStatus,
	user: null as TestUser | null,
	signIn: vi.fn<() => Promise<SignInOutcome | 'ignored'>>(),
	signOut: vi.fn(),
	listeners: new Set<() => void>(),
}));

vi.mock('@/lib/cognito/client', async () => {
	const { useSyncExternalStore } = await import('react');
	const subscribe = (listener: () => void) => {
		auth.listeners.add(listener);
		return () => auth.listeners.delete(listener);
	};
	return {
		useAccountStatus: () => useSyncExternalStore(subscribe, () => auth.status),
		useAuth: () => ({ user: auth.user, signOut: auth.signOut }),
		useIsSigningIn: () => false,
		signIn: auth.signIn,
		onSignOut: () => () => {},
	};
});

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

const setStatus = (status: AccountStatus) => {
	auth.status = status;
	auth.listeners.forEach(listener => listener());
};

beforeEach(() => {
	auth.status = 'signedOut';
	auth.user = null;
	auth.signIn.mockReset();
	auth.signOut.mockReset();
});

afterEach(() => {
	cleanup();
});

const signInButton = () => screen.getByRole('button', { name: 'Sign in' });
const googleButton = () => screen.getByRole('button', { name: 'Continue with Google' });
const popover = (name: string) => screen.queryByRole('dialog', { name });

describe('AccountButton', () => {
	it('shows a blank circle, hidden from screen readers, while restoring', () => {
		auth.status = 'restoring';
		const { container } = render(<AccountButton />);

		expect(screen.queryByRole('button')).toBeNull();
		expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
	});

	it('shows "Sign in" while signed out', () => {
		render(<AccountButton />);

		expect(signInButton().textContent).toBe('Sign in');
		expect(signInButton().getAttribute('aria-expanded')).toBe('false');
	});

	it('shows the first letter of the given name, naming the account by email', () => {
		auth.status = 'signedIn';
		auth.user = { profile: { email: 'ben@example.com', given_name: 'sam' } };
		render(<AccountButton />);

		const circle = screen.getByRole('button', { name: 'Account, ben@example.com' });
		expect(circle.textContent).toBe('S');
	});

	it('falls back to the email\'s first letter without a given name', () => {
		auth.status = 'signedIn';
		auth.user = { profile: { email: 'ben@example.com' } };
		render(<AccountButton />);

		expect(screen.getByRole('button', { name: 'Account, ben@example.com' }).textContent).toBe('B');
	});
});

describe('Sign-in popover', () => {
	it('opens on "Sign in" without starting sign-in', () => {
		render(<AccountButton />);
		fireEvent.click(signInButton());

		expect(popover('Sign in')).not.toBeNull();
		expect(screen.getByText('Keep your watchlist on all your devices.')).toBeTruthy();
		expect(signInButton().getAttribute('aria-expanded')).toBe('true');
		expect(auth.signIn).not.toHaveBeenCalled();
	});

	it('starts sign-in from its Google button', async () => {
		auth.signIn.mockResolvedValue('cancelled');
		render(<AccountButton />);
		fireEvent.click(signInButton());

		await act(async () => fireEvent.click(googleButton()));

		expect(auth.signIn).toHaveBeenCalledTimes(1);
	});

	it('stays open with no error when the popup is closed', async () => {
		auth.signIn.mockResolvedValue('cancelled');
		render(<AccountButton />);
		fireEvent.click(signInButton());

		await act(async () => fireEvent.click(googleButton()));

		expect(popover('Sign in')).not.toBeNull();
		expect(screen.queryByText(/Couldn’t sign you in/)).toBeNull();
	});

	it('stays open and says so politely when sign-in fails', async () => {
		auth.signIn.mockResolvedValue('failed');
		render(<AccountButton />);
		fireEvent.click(signInButton());

		await act(async () => fireEvent.click(googleButton()));

		const error = screen.getByText('Couldn’t sign you in. Try again.');
		expect(error.closest('[aria-live="polite"]')).not.toBeNull();
		expect(error.getAttribute('role')).toBeNull();
		expect(popover('Sign in')).not.toBeNull();
	});

	it('closes on sign-in and focuses the account circle once it shows', async () => {
		auth.signIn.mockResolvedValue('signedIn');
		render(<AccountButton />);
		fireEvent.click(signInButton());

		await act(async () => fireEvent.click(googleButton()));
		expect(popover('Sign in')).toBeNull();

		auth.user = { profile: { email: 'ben@example.com' } };
		act(() => setStatus('signedIn'));

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Account, ben@example.com' }));
		expect(popover('Account')).toBeNull();
	});
});

describe('Account menu', () => {
	const openMenu = () => {
		auth.status = 'signedIn';
		auth.user = { profile: { email: 'ben@example.com' } };
		render(<AccountButton />);
		const circle = screen.getByRole('button', { name: 'Account, ben@example.com' });
		fireEvent.click(circle);
		return circle;
	};

	it('shows the account and its sync status', () => {
		openMenu();

		const menu = popover('Account')!;
		expect(menu.textContent).toContain('Signed in as');
		expect(menu.textContent).toContain('ben@example.com');
		expect(menu.textContent).toContain('0 films synced');
		expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
		expect(screen.queryByRole('menu')).toBeNull();
	});

	it('closes on Escape, returning focus to the circle', () => {
		const circle = openMenu();
		screen.getByRole('button', { name: 'Sign out' }).focus();

		fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

		expect(popover('Account')).toBeNull();
		expect(document.activeElement).toBe(circle);
	});

	it('closes on a press outside, returning focus to the circle if it was inside', () => {
		const circle = openMenu();
		screen.getByRole('button', { name: 'Sign out' }).focus();

		fireEvent.pointerDown(document.body);

		expect(popover('Account')).toBeNull();
		expect(document.activeElement).toBe(circle);
	});

	it('stays open for a press inside it', () => {
		openMenu();

		fireEvent.pointerDown(screen.getByText('Signed in as'));

		expect(popover('Account')).not.toBeNull();
	});
});
