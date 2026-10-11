import { BookmarkSimpleIcon, CheckIcon } from '@phosphor-icons/react';
import type { WatchStatus } from '@/lib/watchlist';
import styles from './WatchStatusBadge.module.css';

type WatchStatusBadgeProps = {
	status: WatchStatus;
};

export default function WatchStatusBadge({ status }: WatchStatusBadgeProps) {
	return (
		<span
			className={`${styles.chip} ${status === 'watched' ? styles.chipWatched : styles.chipToWatch}`}
			aria-hidden="true"
		>
			{status === 'watched' ? <CheckIcon weight="bold" /> : <BookmarkSimpleIcon weight="fill" />}
		</span>
	);
}
