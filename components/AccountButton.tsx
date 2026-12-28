'use client';

import { useCallback, useEffect, useId, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useAccountStatus, useAuth } from '@/lib/cognito/client';
import { useDisclosure } from '@/lib/hooks/useDisclosure';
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
	const { isOpen, isShown, close: startClosing, closeAtOnce, closed, toggle } = useDisclosure();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const focusOnSignIn = useRef(false);
	const popoverId = useId();

	const close = useCallback((returnFocus: boolean) => {
		startClosing();
		if (returnFocus) buttonRef.current?.focus();
	}, [startClosing]);

	// Signing in or out from anywhere closes it too, at once, rather than
	// swapping its content under the pointer.
	useEffect(() => {
		closeAtOnce();
	}, [pathname, status, closeAtOnce]);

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
				{isShown && (
					<HeaderPopover id={popoverId} label="Sign in" anchorRef={buttonRef} onClose={close} isClosing={!isOpen} onClosed={closed}>
						<SignInPanel
							onSignedIn={() => {
								focusOnSignIn.current = true;
								closeAtOnce();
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
			{isShown && (
				<HeaderPopover id={popoverId} label="Account" anchorRef={buttonRef} onClose={close} isClosing={!isOpen} onClosed={closed}>
					<AccountMenu email={email} />
				</HeaderPopover>
			)}
		</div>
	);
}
