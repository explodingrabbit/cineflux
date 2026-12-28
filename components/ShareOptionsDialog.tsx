'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon, ShareNetworkIcon } from '@phosphor-icons/react';
import { afterAnimations } from '@/lib/animations';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { useIsMobile } from '@/lib/hooks/useMediaQuery';
import { canShareNatively, shareOrCopy, type ShareOutcome } from '@/lib/share';
import { cleanShareName, SHARE_NAME_MAX_LENGTH } from '@/lib/watchlist/shareName';
import Button from './Button';
import DialogActions from './DialogActions';
import DialogPanel from './DialogPanel';
import InlineError from './InlineError';
import LiveAnnouncement from './LiveAnnouncement';
import Spinner from './Spinner';
import SwapLabel from './SwapLabel';
import TextButton from './TextButton';
import TextField from './TextField';
import styles from './ShareDialog.module.css';

type CopyLabel = 'Copy link' | 'Link copied';

const COPY_LABELS: CopyLabel[] = ['Copy link', 'Link copied'];

const COPIED_MS = 2000;

type ShareOptionsDialogProps = {
	shareUrl: string;
	// '' for no name.
	savedName: string;
	// Rejects if it failed, which keeps the dialog open with the edited name.
	onSaveName: (name: string) => Promise<void>;
	// Shows the link to copy by hand, even on a phone.
	showLink?: boolean;
	onStopSharing: () => void;
	onClose: () => void;
};

// The link, the name and a way to stop sharing, once there's a link. Open
// while it's mounted.
export default function ShareOptionsDialog({ shareUrl, savedName, onSaveName, showLink = false, onStopSharing, onClose }: ShareOptionsDialogProps) {
	const isMobile = useIsMobile();
	const [name, setName] = useState(savedName);
	const [isSaving, setIsSaving] = useState(false);
	const [hasSaveFailed, setHasSaveFailed] = useState(false);
	const [copyLabel, setCopyLabel] = useState<CopyLabel>('Copy link');
	const [isLinkShown, setIsLinkShown] = useState(showLink);
	const [isNativeShareOffered] = useState(canShareNatively);
	const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const linkRef = useRef<HTMLInputElement>(null);

	const isNameChanged = (cleanShareName(name) ?? name) !== savedName;

	// The name is saved as the dialog closes, however it closes. A close with
	// an unsaved change reopens it at once and closes it again only once the
	// save has worked. Otherwise it's dropped once its closing transition has
	// finished.
	const handleClose = () => {
		const dialog = dialogRef.current;
		if (!dialog) {
			onClose();
			return;
		}
		if (!isNameChanged) {
			afterAnimations(dialog).then(onClose);
			return;
		}
		dialog.showModal();
		if (isSaving) return;
		setIsSaving(true);
		setHasSaveFailed(false);
		onSaveName(name)
			.then(() => onClose())
			.catch(() => setHasSaveFailed(true))
			.finally(() => setIsSaving(false));
	};
	const { dialogRef, handleBackdropClick } = useControlledDialog(true, handleClose);

	useEffect(() => () => clearTimeout(copiedTimer.current), []);

	useEffect(() => {
		if (isLinkShown) linkRef.current?.select();
	}, [isLinkShown]);

	const showCopied = () => {
		setCopyLabel('Link copied');
		clearTimeout(copiedTimer.current);
		copiedTimer.current = setTimeout(() => setCopyLabel('Copy link'), COPIED_MS);
	};

	const handleOutcome = (outcome: ShareOutcome) => {
		if (outcome === 'copied') showCopied();
		if (outcome === 'failed') setIsLinkShown(true);
	};

	const copy = async () => handleOutcome(await shareOrCopy(shareUrl, { native: false }));
	const share = async () => handleOutcome(await shareOrCopy(shareUrl, { native: true }));

	let copyIcon = <CopyIcon size={16} weight="bold" aria-hidden="true" />;
	if (copyLabel === 'Link copied') copyIcon = <CheckIcon size={16} weight="bold" aria-hidden="true" />;
	const isNativeSharePrimary = isMobile && isNativeShareOffered;
	const copyButton = (
		<Button icon={copyIcon} commit={!isNativeSharePrimary} onClick={copy}>
			<SwapLabel labels={COPY_LABELS} current={copyLabel} />
		</Button>
	);
	const stopButton = (
		<TextButton destructive className={styles.stopButton} onClick={onStopSharing} disabled={isSaving}>
			Stop sharing
		</TextButton>
	);

	let linkField: ReactNode;
	if (!isMobile) {
		linkField = <TextField label="Link" readOnly value={shareUrl} inputRef={linkRef} onFocus={event => event.currentTarget.select()} trailing={copyButton} />;
	} else if (isLinkShown) {
		linkField = <TextField label="Link" readOnly value={shareUrl} inputRef={linkRef} onFocus={event => event.currentTarget.select()} />;
	}

	let ending: ReactNode;
	if (isMobile) {
		ending = (
			<>
				{stopButton}
				<DialogActions>
					{copyButton}
					{isNativeSharePrimary && (
						<Button icon={<ShareNetworkIcon size={16} weight="bold" aria-hidden="true" />} commit onClick={share}>Share link</Button>
					)}
				</DialogActions>
			</>
		);
	} else {
		ending = (
			<div className={styles.footer}>
				{stopButton}
				<Button
					icon={isSaving ? <Spinner /> : undefined}
					onClick={() => dialogRef.current?.close()}
					disabled={isSaving}
					aria-busy={isSaving}
				>
					Done
				</Button>
			</div>
		);
	}

	return (
		<DialogPanel dialogRef={dialogRef} onBackdropClick={handleBackdropClick} title="Share your watchlist" size="compact">
			<div className={styles.body}>
				<p className={styles.intro}>Anyone with the link can see your unwatched films, including ones you add later.</p>
				<TextField
					label="Watchlist name"
					value={name}
					onChange={event => setName(event.target.value)}
					maxLength={SHARE_NAME_MAX_LENGTH}
					autoComplete="off"
				/>
				{linkField}
				{hasSaveFailed && <InlineError>Couldn’t save the name. Try again.</InlineError>}
				{ending}
			</div>
			<LiveAnnouncement message={copyLabel === 'Link copied' ? 'Link copied' : ''} />
		</DialogPanel>
	);
}
