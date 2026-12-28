'use client';

const isNotAllowed = (error: unknown) => error instanceof Error && error.name === 'NotAllowedError';

// The native share sheet is offered on phones and tablets only: on a desktop
// it's a poor substitute for copying.
export const canShareNatively = () =>
	typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

// tapAgain: the browser refused because too long had passed since the tap, as
// it can when the link had to be created first; another tap will work.
// failed: the link couldn't be copied, and needs copying by hand.
export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'tapAgain' | 'failed';

// Opens the share sheet where there is one, and copies the link otherwise or
// if the sheet fails. `waited`: the tap was followed by a wait.
export async function shareOrCopy(url: string, { waited = false, native = canShareNatively() } = {}): Promise<ShareOutcome> {
	if (native) {
		try {
			await navigator.share({ url });
			return 'shared';
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
			if (waited && isNotAllowed(error)) return 'tapAgain';
		}
	}

	try {
		await navigator.clipboard.writeText(url);
		return 'copied';
	} catch (error) {
		if (waited && isNotAllowed(error)) return 'tapAgain';
		return 'failed';
	}
}
