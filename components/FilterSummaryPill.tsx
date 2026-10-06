'use client';

import { Funnel, X } from '@phosphor-icons/react';
import styles from './FilterSummaryPill.module.css';

type FilterSummaryPillProps = {
	// e.g. "Mood" or "Genre" — shown as a prefix, and used in the clear
	// button's aria-label.
	label: string;
	// Already human-readable, unjoined, in priority order.
	picks: string[];
	// Joins the visible slice into the pill's summary text — callers differ
	// here (mood reads naturally bullet-separated, genre reads naturally as
	// an "or"-list), so this stays the caller's decision.
	join: (labels: string[]) => string;
	onEdit: () => void;
	onClear: () => void;
	// Escape hatch for a caller that needs to style this one pill
	// differently from its siblings (e.g. hiding it at some breakpoint).
	className?: string;
};

const MAX_VISIBLE_PICKS = 3;

export default function FilterSummaryPill({ label, picks, join, onEdit, onClear, className }: FilterSummaryPillProps) {
	const overflow = picks.length - MAX_VISIBLE_PICKS;

	return (
		<div className={`${styles.pillFilled} ${className ?? ''}`}>
			<button type="button" className={styles.pillFilledMain} onClick={onEdit}>
				<Funnel size={16} weight="regular" aria-hidden="true" />
				<span className={styles.pillFilledTextGroup}>
					<span className={styles.pillFilledLabel}>{label}</span>
					<span className={styles.pillFilledText}>{join(picks.slice(0, MAX_VISIBLE_PICKS))}</span>
				</span>
				{overflow > 0 && <span className={styles.overflow}>+{overflow}</span>}
			</button>
			<button type="button" className={styles.pillClear} aria-label={`Clear ${label} filter`} onClick={onClear}>
				<X size={12} weight="bold" aria-hidden="true" />
			</button>
		</div>
	);
}
