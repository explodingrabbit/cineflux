'use client';

import type { MouseEvent } from 'react';
import { BookmarkSimpleIcon, EyeIcon } from '@phosphor-icons/react';
import type { WatchStatus } from '@/lib/watchlist';
import WatchStatusBadge from './WatchStatusBadge';
import styles from './WatchStatusControls.module.css';

// 'watched' only offers the eye, for a film that's always on the watchlist
// (e.g. the landing page's own watchlist grid, where removing isn't on
// offer); 'full' adds the bookmark, to add or remove the film too.
export type WatchStatusControlsVariant = 'watched' | 'full';

type WatchStatusControlsProps = {
	// undefined = not on the watchlist (only meaningful for variant 'full').
	status: WatchStatus | undefined;
	variant: WatchStatusControlsVariant;
	// The film's title, for the buttons' labels.
	title: string;
	onChange: (next: WatchStatus | undefined) => void;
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
// a card padded around its poster (see FilmGridCard.module.css). At rest
// WatchStatusBadge shows the film's status (nothing for the variant's
// starting state — not listed for 'full', to watch for 'watched'); while
// the controls' parent is hovered or has focus, it gives way to a chip-shaped
// button per action: the eye (only once the film is on the watchlist) and,
// for 'full', the bookmark.
export default function WatchStatusControls({ status, variant, title, onChange }: WatchStatusControlsProps) {
	const isListed = status !== undefined;
	const isWatched = status === 'watched';
	const badgeStatus = variant === 'full' || isWatched ? status : undefined;

	const handle = (next: WatchStatus | undefined) => (e: MouseEvent) => {
		// The controls sit over a card that's a link, or inside one.
		e.preventDefault();
		e.stopPropagation();
		onChange(next);
	};

	const eyeAction = isWatched ? ACTIONS.unwatched : ACTIONS.watched;
	const bookmarkAction = isListed ? ACTIONS.remove : ACTIONS.add;

	return (
		// Spans, not divs: on the film page these sit inside FilmPoster's own
		// <span> wrapper.
		<span className={styles.controls}>
			{badgeStatus && <WatchStatusBadge status={badgeStatus} className={styles.badge} />}
			<span className={styles.buttons}>
				{isListed && (
					<button
						type="button"
						className={styles.button}
						data-active={isWatched || undefined}
						data-kind="eye"
						aria-label={eyeAction.label(title)}
						title={eyeAction.tooltip}
						onClick={handle(isWatched ? 'toWatch' : 'watched')}
					>
						<EyeIcon weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />
					</button>
				)}
				{variant === 'full' && (
					<button
						type="button"
						className={styles.button}
						data-active={isListed || undefined}
						data-kind="bookmark"
						aria-label={bookmarkAction.label(title)}
						title={bookmarkAction.tooltip}
						onClick={handle(isListed ? undefined : 'toWatch')}
					>
						<BookmarkSimpleIcon weight={isListed ? 'fill' : 'regular'} aria-hidden="true" />
					</button>
				)}
			</span>
		</span>
	);
}
