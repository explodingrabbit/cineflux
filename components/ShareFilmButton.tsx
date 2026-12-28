'use client';

import { useEffect, useRef, useState } from 'react';
import { ShareNetworkIcon } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { shareOrCopy } from '@/lib/share';
import IconButton from './IconButton';
import LiveAnnouncement from './LiveAnnouncement';
import Tooltip from './Tooltip';
import styles from './ShareFilmButton.module.css';

const COPIED_MS = 2000;
const FAILED_MS = 4000;

type ShareFilmButtonProps = {
	filmId: number;
	title: string;
	// plain: borderless, beside a dialog's close button. filled: the same on
	// a solid round fill. bordered: a control in its own right.
	variant: 'plain' | 'filled' | 'bordered';
	// For the button itself, e.g. a larger hit area.
	className?: string;
};

// Shares a link to a film's page, which works for anyone, signed in or not:
// the device's share menu on phones and tablets, and a copy elsewhere.
export default function ShareFilmButton({ filmId, title, variant, className }: ShareFilmButtonProps) {
	const [message, setMessage] = useState<string | null>(null);
	const [announcement, setAnnouncement] = useState('');
	const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => () => clearTimeout(messageTimer.current), []);

	const showMessage = (text: string, ms: number) => {
		setMessage(text);
		setAnnouncement(text);
		clearTimeout(messageTimer.current);
		messageTimer.current = setTimeout(() => {
			setMessage(null);
			setAnnouncement('');
		}, ms);
	};

	// The link has no tab on the end, so it keeps working whichever tab the
	// page opens on.
	const share = async () => {
		const outcome = await shareOrCopy(`${window.location.origin}${buildFilmPath(filmId, title)}`);
		if (outcome === 'copied') showMessage('Link copied', COPIED_MS);
		else if (outcome === 'failed') showMessage('Couldn’t copy the link', FAILED_MS);
	};

	return (
		<span className={styles.wrapper}>
			<Tooltip text={message ?? 'Share'} align="end" isShown={message !== null} showOnHover>
				{describedBy => (
					<IconButton
						label={`Share ${title}`}
						icon={<ShareNetworkIcon size={18} weight="bold" aria-hidden="true" />}
						variant={variant}
						className={className}
						aria-describedby={message ? describedBy : undefined}
						onClick={share}
					/>
				)}
			</Tooltip>
			<LiveAnnouncement message={announcement} />
		</span>
	);
}
