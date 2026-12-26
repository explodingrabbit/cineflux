'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccountStatus, useAuth } from '@/lib/cognito/client';
import type { SignInPromptProps } from '@/components/SignInPromptDialog';

export type SignInRequest = {
	// The prompt's wording, if it's needed.
	title: string;
	message: string;
	// Already signed in, or once a stored sign-in has restored.
	action: (accessToken: string) => void;
	// Once signed in from the prompt, if that should differ: the account
	// may not yet hold this browser's changes, or may already have done
	// what was asked. Defaults to action.
	afterSignIn?: (accessToken: string) => void;
};

// restoring: waiting to learn whether a stored sign-in comes back.
// awaitingAccount: signed in from the prompt, waiting for the new access
// token to render, which the popup resolves before.
type Pending = { request: SignInRequest; stage: 'restoring' | 'prompting' | 'awaitingAccount' };

/**
 * Runs an action that needs an account: at once when signed in, otherwise
 * after the visitor signs in from a prompt. While a stored sign-in is
 * restoring it waits to see which. The pending action lives in this
 * component's state only, so it's dropped if the prompt is dismissed or the
 * page changes and can never run later by surprise.
 *
 * Render `<SignInPromptDialog {...prompt} />` while `prompt` is set.
 * `requireSignIn` keeps its identity.
 */
export function useSignInGate() {
	const status = useAccountStatus();
	const auth = useAuth();
	const accessToken = status === 'signedIn' ? auth.user?.access_token : undefined;
	const [pending, setPending] = useState<Pending | null>(null);

	const latest = useRef({ status, accessToken });
	latest.current = { status, accessToken };

	const requireSignIn = useCallback((request: SignInRequest) => {
		const { status: current, accessToken: token } = latest.current;
		if (token) {
			request.action(token);
			return;
		}
		setPending({ request, stage: current === 'restoring' ? 'restoring' : 'prompting' });
	}, []);

	useEffect(() => {
		if (!pending || pending.stage === 'prompting') return;
		if (accessToken) {
			setPending(null);
			const { action, afterSignIn = action } = pending.request;
			if (pending.stage === 'awaitingAccount') afterSignIn(accessToken);
			else action(accessToken);
			return;
		}
		if (pending.stage === 'restoring' && status === 'signedOut') {
			setPending({ ...pending, stage: 'prompting' });
		}
	}, [pending, accessToken, status]);

	let prompt: SignInPromptProps | null = null;
	if (pending?.stage === 'prompting') {
		prompt = {
			title: pending.request.title,
			message: pending.request.message,
			onSignedIn: () => setPending(current => current && { ...current, stage: 'awaitingAccount' }),
			onClose: () => setPending(current => (current?.stage === 'prompting' ? null : current)),
		};
	}

	return { requireSignIn, prompt };
}
