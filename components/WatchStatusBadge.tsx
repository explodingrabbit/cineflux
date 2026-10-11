import { BookmarkSimple, Check } from '@phosphor-icons/react';
import type { WatchStatus } from '@/lib/watchlist';
import styles from './WatchStatusBadge.module.css';

type WatchStatusBadgeProps = {
	status: WatchStatus;
};

export default function WatchStatusBadge({ status }: WatchStatusBadgeProps) {
	return (
		<>
			{status === 'watched' && <span className={styles.scrim} aria-hidden="true" />}
			<span
				className={`${styles.chip} ${status === 'watched' ? styles.chipWatched : styles.chipToWatch}`}
				aria-hidden="true"
			>
				{status === 'watched' ? <Check weight="bold" /> : <BookmarkSimple weight="fill" />}
			</span>
		</>
	);
}
