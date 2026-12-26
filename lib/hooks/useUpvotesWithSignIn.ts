'use client';

import { useCallback, useMemo, useRef } from 'react';
import { isInWatchlist, isWatched } from '@/lib/watchlist';
import { syncWatchlistOnSignIn } from '@/lib/watchlist/signInSync';
import { useSignInGate } from './useSignInGate';
import { useUpvotes, type UpvotesState } from './useUpvotes';

type Options = {
	// The prompt's line under "Sign in to upvote".
	message: string;
	// Checked after signing in from the prompt, before upvoting: false skips it.
	shouldUpvoteAfterSignIn?: (filmId: number, accessToken: string) => Promise<boolean>;
};

/**
 * useUpvotes, with a toggleUpvote that works signed out too: it asks the
 * visitor to sign in, then upvotes the film. That sets the upvote rather than
 * toggling it, since the account may already have upvoted the film. Render
 * `<SignInPromptDialog {...prompt} />` while `prompt` is set.
 */
export function useUpvotesWithSignIn(shareId: string | undefined, options: Options) {
	const upvotes = useUpvotes(shareId);
	const { requireSignIn, prompt } = useSignInGate();
	const { toggleUpvote, addUpvote } = upvotes;
	// Read when pressed, so the toggle keeps its identity for memoised cards.
	const optionsRef = useRef(options);
	optionsRef.current = options;

	const toggleOrSignIn = useCallback(async (filmId: number) => {
		requireSignIn({
			title: 'Sign in to upvote',
			message: optionsRef.current.message,
			action: () => toggleUpvote(filmId),
			afterSignIn: async accessToken => {
				const { shouldUpvoteAfterSignIn } = optionsRef.current;
				if (shouldUpvoteAfterSignIn && !(await shouldUpvoteAfterSignIn(filmId, accessToken))) return;
				addUpvote(filmId);
			},
		});
	}, [requireSignIn, toggleUpvote, addUpvote]);

	const gated: UpvotesState = useMemo(() => ({ ...upvotes, toggleUpvote: toggleOrSignIn }), [upvotes, toggleOrSignIn]);
	return { upvotes: gated, prompt };
}

// What to watch shows this browser's watchlist, which signing in merges with
// the account's: a film the account has since watched or removed is no
// longer one to upvote.
const isStillUnwatchedOnAccount = async (filmId: number, accessToken: string) => {
	await syncWatchlistOnSignIn(accessToken);
	return isInWatchlist(filmId) && !isWatched(filmId);
};

const OWN_LIST_OPTIONS: Options = {
	message: 'Upvotes are saved to your account.',
	shouldUpvoteAfterSignIn: isStillUnwatchedOnAccount,
};

// Upvotes on the visitor's own list, for What to watch.
export const useOwnUpvotesWithSignIn = () => useUpvotesWithSignIn(undefined, OWN_LIST_OPTIONS);
