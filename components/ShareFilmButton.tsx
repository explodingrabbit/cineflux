'use client';

import { useEffect, useRef, useState } from 'react';
import { ShareNetworkIcon } from '@phosphor-icons/react';
import { buildFilmPath } from '@/lib/film-routes';
import { shareOrCopy } from '@/lib/share';
import LiveAnnouncement from './LiveAnnouncement';
import Tooltip from './Tooltip';
import styles from './ShareFilmButton.module.css';

const COPIED_MS = 2000;
const FAILED_MS = 4000;

type ShareFilmButtonProps = {
	filmId: number;
	title: string;
	// plain: borderless, beside a dialog's close button. bordered: a control
	// in its own right.
	variant: 'plain' | 'bordered';
};

// Shares a link to a film's page, which works for anyone, signed in or not:
// the device's share menu on phones and tablets, and a copy elsewhere.
export default function ShareFilmButton({ filmId, title, variant }: ShareFilmButtonProps) {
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

	let className = styles.button;
	if (variant === 'bordered') className += ` ${styles.bordered}`;

	return (
		<span className={styles.wrapper}>
			<Tooltip text={message ?? 'Share'} align="end" isShown={message !== null} showOnHover>
				{describedBy => (
					<button
						type="button"
						className={className}
						aria-label={`Share ${title}`}
						aria-describedby={message ? describedBy : undefined}
						onClick={share}
					>
						<ShareNetworkIcon size={18} weight="bold" aria-hidden="true" />
					</button>
				)}
			</Tooltip>
			<LiveAnnouncement message={announcement} />
		</span>
	);
}
