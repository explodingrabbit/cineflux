'use client';

import type { Ref } from 'react';
import { GoogleLogoIcon } from '@phosphor-icons/react';
import { signIn, useIsSigningIn, type SignInOutcome } from '@/lib/cognito/client';
import Button from './Button';

type GoogleSignInButtonProps = {
	size?: 'md' | 'sm';
	fullWidth?: boolean;
	// Not called for a press ignored because a popup is already open.
	onOutcome?: (outcome: SignInOutcome) => void;
	ref?: Ref<HTMLButtonElement>;
};

// Every place sign-in starts. Disabled while any sign-in popup is open.
export default function GoogleSignInButton({ size, fullWidth, onOutcome, ref }: GoogleSignInButtonProps) {
	const isSigningIn = useIsSigningIn();

	const handleClick = async () => {
		const outcome = await signIn();
		if (outcome !== 'ignored') onOutcome?.(outcome);
	};

	return (
		<Button
			ref={ref}
			size={size}
			fullWidth={fullWidth}
			commit
			icon={<GoogleLogoIcon size={14} weight="bold" aria-hidden="true" />}
			onClick={handleClick}
			disabled={isSigningIn}
		>
			Continue with Google
		</Button>
	);
}
