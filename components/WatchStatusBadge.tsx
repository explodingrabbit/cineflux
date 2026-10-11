import { BookmarkSimpleIcon, EyeIcon } from '@phosphor-icons/react';
import type { WatchStatus } from '@/lib/watchlist';
import styles from './WatchStatusBadge.module.css';

type WatchStatusBadgeProps = {
	status: WatchStatus;
	className?: string;
};

export default function WatchStatusBadge({ status, className }: WatchStatusBadgeProps) {
	return (
		<span
			className={`${styles.chip} ${status === 'watched' ? styles.chipWatched : styles.chipToWatch} ${className ?? ''}`}
			aria-hidden="true"
		>
			{status === 'watched' ? <EyeIcon weight="fill" /> : <BookmarkSimpleIcon weight="fill" />}
		</span>
	);
}
