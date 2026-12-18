'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ShareNetworkIcon } from '@phosphor-icons/react';
import { useAuth } from '@/lib/cognito/client';
import { getOrCreateShareId, lookUpShareId, sharePageUrl, useShareId } from '@/lib/watchlist/shareLink';
import { useIsSyncing } from '@/lib/watchlist/signInSync';
import Button from './Button';
import Spinner from './Spinner';
import styles from './ShareWatchlistButton.module.css';

type Label = 'Share' | 'Link copied' | 'Tap to share';

// Every label the button can show, laid over each other so it's always as
// wide as the widest and nothing moves when the label changes.
const LABELS: Label[] = ['Share', 'Link copied', 'Tap to share'];

const COPIED_MS = 2000;

const isNotAllowed = (error: unknown) => error instanceof Error && error.name === 'NotAllowedError';

// Shares a link to the signed-in user's whole watchlist, whatever is filtered:
// the native share sheet on a phone or tablet, otherwise a copied link.
// Rendered only when signed in.
export default function ShareWatchlistButton() {
	const auth = useAuth();
	const accessToken = auth.isAuthenticated ? auth.user?.access_token : undefined;
	const isSyncing = useIsSyncing();
	const shareId = useShareId();

	const [label, setLabel] = useState<Label>('Share');
	const [isCreating, setIsCreating] = useState(false);
	const [hasCreateFailed, setHasCreateFailed] = useState(false);
	// Shown for copying by hand when the browser wouldn't copy it.
	const [fallbackLink, setFallbackLink] = useState<string | null>(null);
	const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	// Looked up as soon as the button shows, so a later press needn't wait.
	useEffect(() => {
		if (accessToken) lookUpShareId(accessToken);
	}, [accessToken]);

	useEffect(() => () => clearTimeout(copiedTimer.current), []);

	if (!accessToken) return null;

	const showCopied = () => {
		setLabel('Link copied');
		clearTimeout(copiedTimer.current);
		copiedTimer.current = setTimeout(() => setLabel('Share'), COPIED_MS);
	};

	const share = async () => {
		setHasCreateFailed(false);
		setFallbackLink(null);

		let id = shareId;
		// Browsers only allow sharing and copying shortly after a tap, so one
		// that had to wait for the link to be created may be refused.
		const waited = !id;
		if (!id) {
			setIsCreating(true);
			try {
				id = await getOrCreateShareId(accessToken);
			} catch {
				setHasCreateFailed(true);
				return;
			} finally {
				setIsCreating(false);
			}
		}
		const url = sharePageUrl(id);
		setLabel('Share');

		const canShareNatively = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
		if (canShareNatively) {
			try {
				await navigator.share({ url });
				return;
			} catch (error) {
				if (error instanceof Error && error.name === 'AbortError') return;
				if (waited && isNotAllowed(error)) {
					setLabel('Tap to share');
					return;
				}
			}
		}

		try {
			await navigator.clipboard.writeText(url);
			showCopied();
		} catch (error) {
			if (waited && isNotAllowed(error)) {
				setLabel('Tap to share');
				return;
			}
			setFallbackLink(url);
		}
	};

	let icon = <ShareNetworkIcon size={16} weight="bold" aria-hidden="true" />;
	if (isCreating) icon = <Spinner />;
	else if (label === 'Link copied') icon = <CheckIcon size={16} weight="bold" aria-hidden="true" />;

	return (
		<span className={styles.wrapper}>
			<Button icon={icon} onClick={share} disabled={isSyncing || isCreating} aria-busy={isCreating}>
				<span className={styles.labels}>
					{LABELS.map(option => (
						<span key={option} className={option === label ? undefined : styles.hidden} aria-hidden={option !== label}>
							{option}
						</span>
					))}
				</span>
			</Button>
			<span className={styles.announcement} aria-live="polite">
				{label === 'Link copied' ? 'Link copied' : ''}
			</span>
			{hasCreateFailed && (
				<span className={styles.popover} role="alert">Couldn’t create the link. Try again.</span>
			)}
			{fallbackLink && (
				<label className={styles.popover}>
					<span>Copy this link to share your watchlist</span>
					<input
						className={styles.linkField}
						readOnly
						value={fallbackLink}
						autoFocus
						onFocus={event => event.currentTarget.select()}
					/>
				</label>
			)}
		</span>
	);
}
