import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { __resetSignInForTests } from '@/lib/cognito/client';
import GoogleSignInButton from './GoogleSignInButton';

const popup = vi.hoisted(() => ({ signinPopup: vi.fn<(args: unknown) => Promise<unknown>>() }));

vi.mock('oidc-client-ts', async importOriginal => ({
	...await importOriginal<typeof import('oidc-client-ts')>(),
	UserManager: class {
		signinPopup = popup.signinPopup;
	},
}));

beforeEach(() => {
	__resetSignInForTests();
	popup.signinPopup.mockReset();
});

afterEach(() => {
	cleanup();
});

describe('GoogleSignInButton', () => {
	it('disables every Google button while a popup is open, and reports the outcome only to the one pressed', async () => {
		let finish!: (user: unknown) => void;
		popup.signinPopup.mockReturnValue(new Promise(resolve => {
			finish = resolve;
		}));
		const pressed = vi.fn();
		const other = vi.fn();
		render(
			<>
				<GoogleSignInButton onOutcome={pressed} />
				<GoogleSignInButton onOutcome={other} />
			</>
		);
		const [first, second] = screen.getAllByRole('button', { name: 'Continue with Google' }) as HTMLButtonElement[];

		act(() => {
			fireEvent.click(first);
		});

		expect(first.disabled).toBe(true);
		expect(second.disabled).toBe(true);

		await act(async () => finish({ expired: false }));

		expect(first.disabled).toBe(false);
		expect(second.disabled).toBe(false);
		expect(pressed).toHaveBeenCalledExactlyOnceWith('signedIn');
		expect(other).not.toHaveBeenCalled();
	});

	it('is enabled again after a closed popup', async () => {
		popup.signinPopup.mockRejectedValue(new Error('Popup closed by user'));
		const onOutcome = vi.fn();
		render(<GoogleSignInButton onOutcome={onOutcome} />);
		const button = screen.getByRole('button', { name: 'Continue with Google' }) as HTMLButtonElement;

		await act(async () => fireEvent.click(button));

		expect(button.disabled).toBe(false);
		expect(onOutcome).toHaveBeenCalledExactlyOnceWith('cancelled');
	});
});
