'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ShareNetworkIcon } from '@phosphor-icons/react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { SHARE_NAME_MAX_LENGTH } from '@/lib/watchlist/shareName';
import Button from './Button';
import DialogActions from './DialogActions';
import DialogPanel from './DialogPanel';
import InlineError from './InlineError';
import Spinner from './Spinner';
import SwapLabel from './SwapLabel';
import TextField from './TextField';
import styles from './ShareDialog.module.css';

export type ShareSubmitLabel = 'Share' | 'Tap to share';

const SUBMIT_LABELS: ShareSubmitLabel[] = ['Share', 'Tap to share'];

type ShareNameDialogProps = {
	defaultName: string;
	// Tap to share once the link exists but the browser wanted another tap
	// to share it. The name can't change by then.
	submitLabel: ShareSubmitLabel;
	isBusy: boolean;
	error: string | null;
	onSubmit: (name: string) => void;
	onClose: () => void;
};

// Names the watchlist before its first share. Open while it's mounted.
export default function ShareNameDialog({ defaultName, submitLabel, isBusy, error, onSubmit, onClose }: ShareNameDialogProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(true, onClose, { unmountsOnClose: true });
	const inputRef = useRef<HTMLInputElement>(null);
	const [name, setName] = useState(defaultName);

	useEffect(() => {
		inputRef.current?.focus();
		inputRef.current?.select();
	}, []);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!isBusy) onSubmit(name);
	};

	let icon = <ShareNetworkIcon size={16} weight="bold" aria-hidden="true" />;
	if (isBusy) icon = <Spinner />;

	return (
		<DialogPanel dialogRef={dialogRef} onBackdropClick={handleBackdropClick} title="Share your watchlist" size="compact">
			<form className={styles.body} onSubmit={submit}>
				<TextField
					label="Watchlist name"
					hint="Anyone with the link will see this name. The link stays up to date as your watchlist changes."
					inputRef={inputRef}
					value={name}
					onChange={event => setName(event.target.value)}
					maxLength={SHARE_NAME_MAX_LENGTH}
					readOnly={submitLabel === 'Tap to share'}
					autoComplete="off"
				/>
				{error && <InlineError>{error}</InlineError>}
				<DialogActions>
					<Button onClick={() => dialogRef.current?.close()}>Cancel</Button>
					<Button type="submit" commit icon={icon} disabled={isBusy} aria-busy={isBusy}>
						<SwapLabel labels={SUBMIT_LABELS} current={submitLabel} />
					</Button>
				</DialogActions>
			</form>
		</DialogPanel>
	);
}
