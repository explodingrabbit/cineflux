import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AccountStatus, SignInOutcome } from '@/lib/cognito/client';
import SignInPromptDialog from '@/components/SignInPromptDialog';
import { useSignInGate } from './useSignInGate';

const auth = vi.hoisted(() => ({
	status: 'signedOut' as AccountStatus,
	accessToken: undefined as string | undefined,
	signIn: vi.fn<() => Promise<SignInOutcome | 'ignored'>>(),
	listeners: new Set<() => void>(),
}));

vi.mock('@/lib/cognito/client', async () => {
	const { useSyncExternalStore } = await import('react');
	const subscribe = (listener: () => void) => {
		auth.listeners.add(listener);
		return () => auth.listeners.delete(listener);
	};
	const useStatus = () => useSyncExternalStore(subscribe, () => auth.status);
	return {
		useAccountStatus: useStatus,
		useAuth: () => {
			useStatus();
			return { user: auth.accessToken ? { access_token: auth.accessToken } : null };
		},
		useIsSigningIn: () => false,
		signIn: auth.signIn,
	};
});

const setAccount = (status: AccountStatus, accessToken?: string) => {
	auth.status = status;
	auth.accessToken = accessToken;
	auth.listeners.forEach(listener => listener());
};

const action = vi.fn();
const afterSignIn = vi.fn();

function Harness({ withAfterSignIn = false }: { withAfterSignIn?: boolean }) {
	const { requireSignIn, prompt } = useSignInGate();
	const request = { title: 'Sign in to upvote', message: 'Upvotes are saved to your account.', action };
	return (
		<>
			<button type="button" onClick={() => requireSignIn(withAfterSignIn ? { ...request, afterSignIn } : request)}>
				Upvote
			</button>
			{prompt && <SignInPromptDialog {...prompt} />}
		</>
	);
}

beforeEach(() => {
	auth.status = 'signedOut';
	auth.accessToken = undefined;
	auth.signIn.mockReset();
	action.mockReset();
	afterSignIn.mockReset();
});

afterEach(() => {
	cleanup();
});

const opener = () => screen.getByRole('button', { name: 'Upvote' });
const prompt = () => screen.queryByRole('dialog', { name: 'Sign in to upvote' });
const google = () => screen.getByRole('button', { name: 'Continue with Google' });

const openPrompt = () => {
	render(<Harness />);
	opener().focus();
	fireEvent.click(opener());
};

describe('useSignInGate', () => {
	it('runs the action at once when signed in', () => {
		auth.status = 'signedIn';
		auth.accessToken = 'token';
		render(<Harness />);

		fireEvent.click(opener());

		expect(action).toHaveBeenCalledWith('token');
		expect(prompt()).toBeNull();
	});

	it('prompts when signed out, without running the action', () => {
		openPrompt();

		expect(prompt()?.textContent).toContain('Upvotes are saved to your account.');
		expect(action).not.toHaveBeenCalled();
	});

	it('runs the action once the signed-in account has rendered, closing the prompt', async () => {
		auth.signIn.mockResolvedValue('signedIn');
		openPrompt();

		await act(async () => fireEvent.click(google()));
		expect(prompt()).toBeNull();
		expect(action).not.toHaveBeenCalled();

		act(() => setAccount('signedIn', 'token'));
		expect(action).toHaveBeenCalledExactlyOnceWith('token');
	});

	it('runs afterSignIn instead, when given, once signed in from the prompt', async () => {
		auth.signIn.mockResolvedValue('signedIn');
		render(<Harness withAfterSignIn />);
		fireEvent.click(opener());

		await act(async () => fireEvent.click(google()));
		act(() => setAccount('signedIn', 'token'));

		expect(afterSignIn).toHaveBeenCalledExactlyOnceWith('token');
		expect(action).not.toHaveBeenCalled();
	});

	it('stays open with no error when the popup is closed', async () => {
		auth.signIn.mockResolvedValue('cancelled');
		openPrompt();

		await act(async () => fireEvent.click(google()));

		expect(prompt()).not.toBeNull();
		expect(screen.queryByText(/Couldn’t sign you in/)).toBeNull();
	});

	it('stays open and says so politely when sign-in fails', async () => {
		auth.signIn.mockResolvedValue('failed');
		openPrompt();

		await act(async () => fireEvent.click(google()));

		const error = screen.getByText('Couldn’t sign you in. Try again.');
		expect(error.closest('[aria-live="polite"]')).not.toBeNull();
		expect(prompt()).not.toBeNull();
	});

	it('forgets the action when dismissed, returning focus to the control that opened it', () => {
		openPrompt();

		fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
		expect(prompt()).toBeNull();
		expect(document.activeElement).toBe(opener());

		act(() => setAccount('signedIn', 'token'));
		expect(action).not.toHaveBeenCalled();
	});

	it('holds a press while restoring, then acts as normal once the session is restored', () => {
		auth.status = 'restoring';
		render(<Harness withAfterSignIn />);

		fireEvent.click(opener());
		expect(prompt()).toBeNull();

		act(() => setAccount('signedIn', 'token'));
		expect(action).toHaveBeenCalledExactlyOnceWith('token');
		expect(afterSignIn).not.toHaveBeenCalled();
	});

	it('holds a press while restoring, then prompts if the session doesn\'t come back', () => {
		auth.status = 'restoring';
		render(<Harness />);

		fireEvent.click(opener());
		act(() => setAccount('signedOut'));

		expect(prompt()).not.toBeNull();
		expect(action).not.toHaveBeenCalled();
	});
});
