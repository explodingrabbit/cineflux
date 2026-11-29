'use client';

import type { MouseEvent } from 'react';
import { BookmarkSimpleIcon, EyeIcon } from '@phosphor-icons/react';
import { isWatchedStatus, statusAfterBookmark, statusAfterEye, type WatchStatus } from '@/lib/watchlist';
import WatchStatusBadge from './WatchStatusBadge';
import styles from './WatchStatusControls.module.css';

// 'watched' only offers the eye, for a film that's always in the watchlist
// store (e.g. the landing page's own watchlist grid, where the bookmark isn't
// on offer); 'full' adds the bookmark, to queue or dequeue the film too.
export type WatchStatusControlsVariant = 'watched' | 'full';

type WatchStatusControlsProps = {
	// undefined = not on the watchlist (only meaningful for variant 'full').
	status: WatchStatus | undefined;
	variant: WatchStatusControlsVariant;
	// The film's title, for the buttons' labels.
	title: string;
	onChange: (next: WatchStatus | undefined) => void;
	// Fades the controls out and takes them out of reach, pointer and
	// keyboard alike — for a poster shrunk too small to fit them.
	hidden?: boolean;
};

// `tooltip` is the short form shown on hover; `label` names the film too,
// for a screen reader that hears the button out of the poster's context.
const ACTIONS = {
	add: { tooltip: 'Add to watchlist', label: (title: string) => `Add ${title} to watchlist` },
	remove: { tooltip: 'Remove from watchlist', label: (title: string) => `Remove ${title} from watchlist` },
	watched: { tooltip: 'Mark as watched', label: (title: string) => `Mark ${title} as watched` },
	unwatched: { tooltip: 'Mark as unwatched', label: (title: string) => `Mark ${title} as unwatched` },
};

// Pinned to the top-right corner of a poster — of its nearest positioned
// ancestor, offset inward by --poster-controls-offset where that ancestor is
// a card padded around its poster. At rest
// WatchStatusBadge shows the film's status (nothing for the variant's
// starting state — not listed for 'full', to watch for 'watched'); while
// the controls' parent is hovered or has focus, it gives way to a chip-shaped
// button per action: the eye (on a film not yet on the watchlist it saves the
// film as already watched) and, for 'full', the bookmark. The bookmark is
// filled only while the film is queued; on a watched film it queues it again.
export default function WatchStatusControls({ status, variant, title, onChange, hidden }: WatchStatusControlsProps) {
	const isQueued = status === 'toWatch';
	const isWatched = isWatchedStatus(status);
	const badgeStatus = variant === 'full' || isWatched ? status : undefined;

	const handle = (next: WatchStatus | undefined) => (e: MouseEvent) => {
		// The controls sit over a card that's a link, or inside one.
		e.preventDefault();
		e.stopPropagation();
		onChange(next);
	};

	const eyeAction = isWatched ? ACTIONS.unwatched : ACTIONS.watched;
	const bookmarkAction = isQueued ? ACTIONS.remove : ACTIONS.add;

	return (
		// Spans, not divs: on the film page these sit inside the poster's own
		// <span> wrapper.
		<span className={`${styles.controls} ${hidden ? styles.hidden : ''}`}>
			{badgeStatus && <WatchStatusBadge status={badgeStatus} className={styles.badge} />}
			<span className={styles.buttons}>
				<button
					type="button"
					className={`${styles.button} ${isWatched ? styles.watched : styles.idle}`}
					aria-label={eyeAction.label(title)}
					title={eyeAction.tooltip}
					onClick={handle(statusAfterEye(status))}
				>
					<EyeIcon weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />
				</button>
				{variant === 'full' && (
					<button
						type="button"
						className={`${styles.button} ${isQueued ? styles.listed : styles.idle}`}
						aria-label={bookmarkAction.label(title)}
						title={bookmarkAction.tooltip}
						onClick={handle(statusAfterBookmark(status))}
					>
						<BookmarkSimpleIcon weight={isQueued ? 'fill' : 'regular'} aria-hidden="true" />
					</button>
				)}
			</span>
		</span>
	);
}
