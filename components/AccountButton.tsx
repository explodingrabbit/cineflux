'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAccountStatus, useAuth } from '@/lib/cognito/client';
import AccountMenu from './AccountMenu';
import HeaderPopover from './HeaderPopover';
import SignInPanel from './SignInPanel';
import styles from './AccountButton.module.css';

const firstLetter = (text: unknown) => {
	if (typeof text !== 'string') return '';
	return (Array.from(text.trim())[0] ?? '').toLocaleUpperCase();
};

// The header's way to sign in, and once signed in to see the account and
// sign out. Neutral at all times: orange marks saved films and choices.
export default function AccountButton() {
	const status = useAccountStatus();
	const auth = useAuth();
	const pathname = usePathname();
	const [isOpen, setIsOpen] = useState(false);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const focusOnSignIn = useRef(false);
	const popoverId = useId();

	const close = useCallback((returnFocus: boolean) => {
		setIsOpen(false);
		if (returnFocus) buttonRef.current?.focus();
	}, []);

	// Signing in or out from anywhere closes it too, rather than swapping its
	// content under the pointer.
	useEffect(() => {
		setIsOpen(false);
	}, [pathname, status]);

	// The popup resolves before the signed-in state has rendered, so the
	// account circle to focus only exists from here.
	useEffect(() => {
		if (status !== 'signedIn' || !focusOnSignIn.current) return;
		focusOnSignIn.current = false;
		buttonRef.current?.focus();
	}, [status]);

	if (status === 'restoring') {
		return (
			<div className={styles.wrapper}>
				<span className={styles.placeholder} aria-hidden="true" />
			</div>
		);
	}

	const toggle = () => setIsOpen(open => !open);

	if (status === 'signedOut') {
		return (
			<div className={styles.wrapper}>
				<button
					ref={buttonRef}
					type="button"
					className={styles.signIn}
					aria-expanded={isOpen}
					aria-controls={isOpen ? popoverId : undefined}
					onClick={toggle}
				>
					Sign in
				</button>
				{isOpen && (
					<HeaderPopover id={popoverId} label="Sign in" anchorRef={buttonRef} onClose={close}>
						<SignInPanel
							onSignedIn={() => {
								focusOnSignIn.current = true;
								setIsOpen(false);
							}}
						/>
					</HeaderPopover>
				)}
			</div>
		);
	}

	const email = typeof auth.user?.profile.email === 'string' ? auth.user.profile.email : '';
	const initial = firstLetter(auth.user?.profile.given_name) || firstLetter(email);

	return (
		<div className={styles.wrapper}>
			<button
				ref={buttonRef}
				type="button"
				className={styles.circle}
				aria-label={email ? `Account, ${email}` : 'Account'}
				aria-expanded={isOpen}
				aria-controls={isOpen ? popoverId : undefined}
				onClick={toggle}
			>
				<span aria-hidden="true">{initial}</span>
			</button>
			{isOpen && (
				<HeaderPopover id={popoverId} label="Account" anchorRef={buttonRef} onClose={close}>
					<AccountMenu email={email} />
				</HeaderPopover>
			)}
		</div>
	);
}
