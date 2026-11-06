import { BookmarkSimpleIcon, EyeIcon } from '@phosphor-icons/react';
import { isWatchedStatus, type WatchStatus } from '@/lib/watchlist';
import styles from './WatchStatusBadge.module.css';

type WatchStatusBadgeProps = {
	status: WatchStatus;
	className?: string;
};

export default function WatchStatusBadge({ status, className }: WatchStatusBadgeProps) {
	const isWatched = isWatchedStatus(status);
	return (
		<span
			className={`${styles.chip} ${isWatched ? styles.chipWatched : styles.chipToWatch} ${className ?? ''}`}
			aria-hidden="true"
		>
			{isWatched ? <EyeIcon weight="fill" /> : <BookmarkSimpleIcon weight="fill" />}
		</span>
	);
}
