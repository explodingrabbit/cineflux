import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AccountStatus, SignInOutcome } from '@/lib/cognito/client';
import { __resetWatchlistForTests, addToWatchlist, getWatchlist } from '@/lib/watchlist';
import { __resetSyncedAccessTokenForTests, syncWatchlistOnSignIn } from '@/lib/watchlist/signInSync';
import AccountButton from './AccountButton';

type TestUser = { access_token?: string; profile: { email?: string; given_name?: string } };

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

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

const setStatus = (status: AccountStatus) => {
	auth.status = status;
	auth.listeners.forEach(listener => listener());
};

beforeEach(() => {
	navigation.pathname = '/';
	auth.status = 'signedOut';
	auth.user = null;
	auth.signIn.mockReset();
	auth.signOut.mockReset();
	window.localStorage.clear();
	__resetWatchlistForTests();
	__resetSyncedAccessTokenForTests();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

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

describe('Closing the popover', () => {
	it('closes when the page changes', () => {
		const { rerender } = render(<AccountButton />);
		fireEvent.click(signInButton());

		navigation.pathname = '/film/603';
		rerender(<AccountButton />);

		expect(popover('Sign in')).toBeNull();
	});

	it('closes, without switching to the account menu, when signing in elsewhere', () => {
		render(<AccountButton />);
		fireEvent.click(signInButton());

		auth.user = { profile: { email: 'ben@example.com' } };
		act(() => setStatus('signedIn'));

		expect(popover('Sign in')).toBeNull();
		expect(popover('Account')).toBeNull();
		expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Account, ben@example.com' }));
	});

	it('closes the account menu when signed out elsewhere', () => {
		auth.status = 'signedIn';
		auth.user = { profile: { email: 'ben@example.com' } };
		render(<AccountButton />);
		fireEvent.click(screen.getByRole('button', { name: 'Account, ben@example.com' }));

		auth.user = null;
		act(() => setStatus('signedOut'));

		expect(popover('Account')).toBeNull();
		expect(popover('Sign in')).toBeNull();
	});
});

describe('Account menu', () => {
	const openMenu = () => {
		auth.status = 'signedIn';
		auth.user = { access_token: 'token', profile: { email: 'ben@example.com' } };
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
		expect(menu.textContent).toContain('Syncing…');
		expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
		expect(screen.queryByRole('menu')).toBeNull();
	});

	it('closes on Escape, returning focus to the circle', async () => {
		const circle = openMenu();
		screen.getByRole('button', { name: 'Sign out' }).focus();

		fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

		expect(document.activeElement).toBe(circle);
		await waitFor(() => expect(popover('Account')).toBeNull());
	});

	it('closes on a press outside, returning focus to the circle if it was inside', async () => {
		const circle = openMenu();
		screen.getByRole('button', { name: 'Sign out' }).focus();

		fireEvent.pointerDown(document.body);

		expect(document.activeElement).toBe(circle);
		await waitFor(() => expect(popover('Account')).toBeNull());
	});

	it('stays, inert, as it fades out, and turns around when opened again meanwhile', async () => {
		const circle = openMenu();

		fireEvent.click(circle);
		expect(popover('Account')?.hasAttribute('inert')).toBe(true);
		expect(circle.getAttribute('aria-expanded')).toBe('false');

		fireEvent.click(circle);
		expect(popover('Account')?.hasAttribute('inert')).toBe(false);
		await act(async () => {});
		expect(popover('Account')).not.toBeNull();
	});

	it('stays open for a press inside it', () => {
		openMenu();

		fireEvent.pointerDown(screen.getByText('Signed in as'));

		expect(popover('Account')).not.toBeNull();
	});
});

describe('Account menu sync status', () => {
	const renderMenu = () => {
		auth.status = 'signedIn';
		auth.user = { access_token: 'token', profile: { email: 'ben@example.com' } };
		render(<AccountButton />);
		fireEvent.click(screen.getByRole('button', { name: 'Account, ben@example.com' }));
		return popover('Account')!;
	};

	it('counts the films synced, as the Watchlist panel does', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => json({ entries: [
			{ filmId: 1, title: 'Stalker', year: 1979, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' },
			{ filmId: 2, title: 'Heat', year: 1995, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' },
		] })));
		const menu = renderMenu();

		await act(async () => {
			await syncWatchlistOnSignIn('token');
		});

		expect(menu.textContent).toContain('2 films synced');
	});

	it('says when the sync failed', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'down' }, 500)));
		const menu = renderMenu();

		await act(async () => {
			await syncWatchlistOnSignIn('token');
		});

		expect(menu.textContent).toContain('Couldn’t sync your watchlist.');
	});
});

describe('Sign out', () => {
	let fetchMock: ReturnType<typeof vi.fn>;
	const syncRequests = () => fetchMock.mock.calls.filter(([url]) => url === '/api/watchlist/sync');

	const renderMenu = () => {
		auth.status = 'signedIn';
		auth.user = { access_token: 'token', profile: { email: 'ben@example.com' } };
		render(<AccountButton />);
		fireEvent.click(screen.getByRole('button', { name: 'Account, ben@example.com' }));
	};

	const clickSignOut = async () => {
		await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
	};

	it('syncs again first, even for a token already synced, then signs out', async () => {
		fetchMock = vi.fn(async () => json({ entries: [] }));
		vi.stubGlobal('fetch', fetchMock);
		await syncWatchlistOnSignIn('token');
		renderMenu();

		await clickSignOut();

		expect(syncRequests()).toHaveLength(2);
		expect(auth.signOut).toHaveBeenCalledTimes(1);
	});

	it('asks before signing out when the sync succeeds but signing out fails', async () => {
		fetchMock = vi.fn(async () => json({ entries: [] }));
		vi.stubGlobal('fetch', fetchMock);
		auth.signOut.mockRejectedValueOnce(new Error('storage unavailable'));
		renderMenu();

		await clickSignOut();

		expect(auth.signOut).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('dialog', { name: 'Sign out without syncing?' })).toBeTruthy();
		// The menu's own button, before the confirm's in the page.
		const [menuButton] = screen.getAllByRole('button', { name: 'Sign out' }) as HTMLButtonElement[];
		expect(menuButton.disabled).toBe(false);
	});

	it('shows "Signing out…" on a disabled button while it syncs', async () => {
		fetchMock = vi.fn(() => new Promise<Response>(() => {}));
		vi.stubGlobal('fetch', fetchMock);
		renderMenu();

		await clickSignOut();

		const button = screen.getByRole('button', { name: 'Signing out…' }) as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		expect(auth.signOut).not.toHaveBeenCalled();
	});

	it('asks before signing out when the sync fails, and Cancel keeps the local watchlist', async () => {
		fetchMock = vi.fn(async () => {
			throw new Error('offline');
		});
		vi.stubGlobal('fetch', fetchMock);
		addToWatchlist({ filmId: 1, title: 'Stalker', year: 1979, posterPath: null, addedAt: '2026-01-01T00:00:00.000Z' });
		renderMenu();

		await clickSignOut();

		const confirm = screen.getByRole('dialog', { name: 'Sign out without syncing?' });
		expect(confirm.textContent).toContain('Your latest changes couldn’t be saved to your account.');
		expect(auth.signOut).not.toHaveBeenCalled();

		await act(async () => fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' })));

		expect(screen.queryByRole('dialog', { name: 'Sign out without syncing?' })).toBeNull();
		expect(auth.signOut).not.toHaveBeenCalled();
		expect(getWatchlist().map(entry => entry.title)).toEqual(['Stalker']);
	});

	it('leaves Escape in the confirm to the confirm, keeping the menu open', async () => {
		fetchMock = vi.fn(async () => json({ error: 'down' }, 500));
		vi.stubGlobal('fetch', fetchMock);
		renderMenu();
		await clickSignOut();

		fireEvent.keyDown(screen.getByRole('dialog', { name: 'Sign out without syncing?' }), { key: 'Escape' });

		expect(popover('Account')).not.toBeNull();
	});

	it('signs out from the confirm', async () => {
		fetchMock = vi.fn(async () => json({ error: 'down' }, 500));
		vi.stubGlobal('fetch', fetchMock);
		renderMenu();
		await clickSignOut();

		const confirm = screen.getByRole('dialog', { name: 'Sign out without syncing?' });
		await act(async () => fireEvent.click(within(confirm).getByRole('button', { name: 'Sign out' })));

		expect(auth.signOut).toHaveBeenCalledTimes(1);
	});
});
