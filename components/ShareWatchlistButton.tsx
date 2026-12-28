'use client';

import { useEffect, useRef, useState } from 'react';
import { ShareNetworkIcon } from '@phosphor-icons/react';
import { useAuth } from '@/lib/cognito/client';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useSignInGate } from '@/lib/hooks/useSignInGate';
import { shareOrCopy } from '@/lib/share';
import {
	createShareLink,
	getShareLink,
	lookUpShareLink,
	renameShareLink,
	sharePageUrl,
	stopSharing,
	useShareLink,
} from '@/lib/watchlist/shareLink';
import { SHARE_NAME_MAX_LENGTH } from '@/lib/watchlist/shareName';
import { syncWatchlistOnSignIn, useIsSyncing } from '@/lib/watchlist/signInSync';
import Button from './Button';
import ConfirmDialog from './ConfirmDialog';
import LiveAnnouncement from './LiveAnnouncement';
import ShareNameDialog, { type ShareSubmitLabel } from './ShareNameDialog';
import ShareOptionsDialog from './ShareOptionsDialog';
import SignInPromptDialog from './SignInPromptDialog';
import Spinner from './Spinner';
import Tooltip from './Tooltip';
import styles from './ShareWatchlistButton.module.css';

const COPIED_MS = 2000;

// stop is the confirm, open over the options.
type OpenDialog = 'none' | 'name' | 'options' | 'stop';

// "<first name>’s watchlist" from the sign-in, or empty without a first name
// or where that would be too long to save.
const defaultNameFor = (givenName: unknown): string => {
	if (typeof givenName !== 'string' || !givenName.trim()) return '';
	const name = `${givenName.trim()}’s watchlist`;
	return name.length > SHARE_NAME_MAX_LENGTH ? '' : name;
};

// Shares a link to the signed-in user's whole watchlist, whatever is filtered.
// The first share names the list; after that the button opens the link, the
// name and a way to stop sharing. Signed out, it asks the visitor to sign in
// first.
export default function ShareWatchlistButton() {
	const auth = useAuth();
	const accessToken = auth.isAuthenticated ? auth.user?.access_token : undefined;
	const givenName = auth.user?.profile?.given_name;
	const isSyncing = useIsSyncing();
	const shareLink = useShareLink();
	const { requireSignIn, prompt } = useSignInGate();

	const [isCopiedShown, setIsCopiedShown] = useState(false);
	const [openDialog, setOpenDialog] = useState<OpenDialog>('none');
	const [isLookingUp, setIsLookingUp] = useState(false);
	const [isCreating, setIsCreating] = useState(false);
	const [createError, setCreateError] = useState<string | null>(null);
	const [submitLabel, setSubmitLabel] = useState<ShareSubmitLabel>('Share');
	// The options opened because the new link couldn't be copied, so they
	// show it to copy by hand.
	const [isLinkToCopyByHand, setIsLinkToCopyByHand] = useState(false);
	const [announcement, setAnnouncement] = useState('');
	const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const captureScrollPosition = useScrollLock(openDialog !== 'none');

	// Looked up as soon as the button shows, so a press needn't wait.
	useEffect(() => {
		if (accessToken) lookUpShareLink(accessToken);
	}, [accessToken]);

	useEffect(() => () => clearTimeout(copiedTimer.current), []);

	const showCopied = () => {
		setIsCopiedShown(true);
		setAnnouncement('Link copied');
		clearTimeout(copiedTimer.current);
		copiedTimer.current = setTimeout(() => {
			setIsCopiedShown(false);
			setAnnouncement('');
		}, COPIED_MS);
	};

	// Closing by unmounting doesn't return focus the way a dialog's own close
	// does.
	const closeDialogs = () => {
		setOpenDialog('none');
		buttonRef.current?.focus({ preventScroll: true });
	};

	// afterSignIn: just signed in, so the account's list may not hold this
	// browser's films yet, and its link isn't known.
	const open = async (token: string, { afterSignIn = false } = {}) => {
		captureScrollPosition();
		setAnnouncement('');
		let known = getShareLink();
		if (afterSignIn || known === undefined) {
			setIsLookingUp(true);
			if (afterSignIn) await syncWatchlistOnSignIn(token);
			await lookUpShareLink(token);
			setIsLookingUp(false);
			known = getShareLink();
		}
		setCreateError(null);
		setSubmitLabel('Share');
		setIsLinkToCopyByHand(false);
		// Unknown even now: the name dialog, whose share returns any link
		// there turns out to be.
		setOpenDialog(known ? 'options' : 'name');
	};

	const shareNew = async (name: string) => {
		if (!accessToken) return;
		setCreateError(null);
		// Browsers only allow sharing and copying shortly after a tap, so one
		// that had to wait for the link to be created may be refused.
		const waited = !getShareLink();
		let shareId: string;
		setIsCreating(true);
		try {
			shareId = (await createShareLink(accessToken, name)).shareId;
		} catch {
			setCreateError('Couldn’t create the link. Try again.');
			return;
		} finally {
			setIsCreating(false);
		}

		const outcome = await shareOrCopy(sharePageUrl(shareId), { waited });
		if (outcome === 'tapAgain') {
			setSubmitLabel('Tap to share');
			return;
		}
		if (outcome === 'failed') {
			setIsLinkToCopyByHand(true);
			setOpenDialog('options');
			return;
		}
		closeDialogs();
		if (outcome === 'copied') showCopied();
	};

	const confirmStop = async () => {
		if (!accessToken) return;
		await stopSharing(accessToken);
		closeDialogs();
		setAnnouncement('Stopped sharing');
	};

	let icon = <ShareNetworkIcon size={16} weight="bold" aria-hidden="true" />;
	if (isLookingUp) icon = <Spinner />;

	return (
		<span className={styles.wrapper}>
			<Tooltip text="Link copied" align="end" isShown={isCopiedShown}>
				{() => (
					<Button
						ref={buttonRef}
						icon={icon}
						onClick={() => requireSignIn({
							title: 'Sign in to share your watchlist',
							message: 'Sharing uses your account, so the link stays up to date as your list changes.',
							action: token => open(token),
							afterSignIn: token => open(token, { afterSignIn: true }),
						})}
						disabled={isSyncing || isLookingUp}
						aria-busy={isLookingUp}
					>
						Share
					</Button>
				)}
			</Tooltip>
			<LiveAnnouncement message={announcement} />
			{openDialog === 'name' && (
				<ShareNameDialog
					defaultName={defaultNameFor(givenName)}
					submitLabel={submitLabel}
					isBusy={isCreating}
					error={createError}
					onSubmit={shareNew}
					onClose={() => setOpenDialog('none')}
				/>
			)}
			{accessToken && shareLink && (openDialog === 'options' || openDialog === 'stop') && (
				<ShareOptionsDialog
					shareUrl={sharePageUrl(shareLink.shareId)}
					savedName={shareLink.name ?? ''}
					onSaveName={name => renameShareLink(accessToken, name)}
					showLink={isLinkToCopyByHand}
					onStopSharing={() => setOpenDialog('stop')}
					onClose={() => setOpenDialog('none')}
				/>
			)}
			{openDialog === 'stop' && (
				<ConfirmDialog
					title="Stop sharing your watchlist?"
					message="The link will stop working for everyone who has it. If you share again, you’ll get a new link."
					confirmLabel="Stop sharing"
					destructive
					onConfirm={confirmStop}
					errorMessage="Couldn’t stop sharing. Try again."
					onClose={() => setOpenDialog('options')}
				/>
			)}
			{prompt && <SignInPromptDialog {...prompt} />}
		</span>
	);
}
