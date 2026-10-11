'use client';

import { BookmarkSimpleIcon, CheckIcon } from '@phosphor-icons/react';
import type { WatchStatus } from '@/lib/watchlist';
import styles from './WatchStatusToggle.module.css';

// 'watched' only flips a film already on the watchlist between to-watch and
// watched (e.g. the landing page's own watchlist grid, where removing isn't
// on offer); 'full' also cycles through "not on the watchlist."
export type WatchStatusToggleVariant = 'watched' | 'full';

const CYCLES: Record<WatchStatusToggleVariant, (WatchStatus | undefined)[]> = {
	watched: ['toWatch', 'watched'],
	full: [undefined, 'toWatch', 'watched'],
};

export const nextWatchStatus = (
	status: WatchStatus | undefined,
	variant: WatchStatusToggleVariant
): WatchStatus | undefined => {
	const cycle = CYCLES[variant];
	return cycle[(cycle.indexOf(status) + 1) % cycle.length];
};

// Names what a click will do, not the current state — the chip's icon
// already shows that.
const actionLabel = (status: WatchStatus | undefined, next: WatchStatus | undefined, title: string) => {
	if (next === undefined) return `Remove ${title} from watchlist`;
	if (next === 'watched') return `Mark ${title} as watched`;
	return status === undefined ? `Add ${title} to watchlist` : `Mark ${title} as unwatched`;
};

type WatchStatusToggleProps = {
	// undefined = not on the watchlist (only meaningful for variant 'full').
	status: WatchStatus | undefined;
	variant: WatchStatusToggleVariant;
	// The film's title, for the button's label.
	title: string;
	onChange: (next: WatchStatus | undefined) => void;
	// Lets a caller control this control's own visibility/position (e.g.
	// hidden until its poster is hovered/focused) without this component
	// needing to know what it's layered over — see FilmGridCard.module.css's
	// own .statusToggle.
	className?: string;
};

// A corner chip meant to sit over a poster (see FilmPoster's `overlay` slot)
// that steps through the variant's watch states on each click — each state
// drawn the same as WatchStatusBadge's read-only chip for it, with "watched"
// growing into a "Watched" pill so the label has somewhere to go.
//
// data-set marks any state other than the variant's starting one, so a
// caller can keep the chip visible at rest once it's saying something (a
// film added, or marked watched) and reveal it only on hover otherwise.
export default function WatchStatusToggle({ status, variant, title, onChange, className }: WatchStatusToggleProps) {
	const next = nextWatchStatus(status, variant);

	return (
		<button
			type="button"
			aria-label={actionLabel(status, next, title)}
			data-status={status ?? 'none'}
			data-set={status !== CYCLES[variant][0] ? '' : undefined}
			className={`${styles.toggle} ${className ?? ''}`}
			onClick={e => {
				e.preventDefault();
				e.stopPropagation();
				onChange(next);
			}}
		>
			{status === 'watched' ? (
				<>
					<span className={styles.text}>Watched</span>
					<CheckIcon weight="bold" aria-hidden="true" />
				</>
			) : (
				<BookmarkSimpleIcon weight={status === 'toWatch' ? 'fill' : 'regular'} aria-hidden="true" />
			)}
		</button>
	);
}
