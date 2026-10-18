'use client';

import { Funnel, X } from '@phosphor-icons/react';
import styles from './FilterSummaryPill.module.css';

type FilterSummaryPillProps = {
	// e.g. "Mood" or "Genre" — shown as a prefix, and used in the clear
	// button's aria-label.
	label: string;
	// Already human-readable, unjoined, in priority order.
	picks: string[];
	onEdit: () => void;
	onClear: () => void;
	// Escape hatch for a caller that needs to style this one pill
	// differently from its siblings (e.g. hiding it at some breakpoint).
	className?: string;
};

const MAX_VISIBLE_PICKS = 3;

export default function FilterSummaryPill({ label, picks, onEdit, onClear, className }: FilterSummaryPillProps) {
	const overflow = picks.length - MAX_VISIBLE_PICKS;

	return (
		<div className={`${styles.pillFilled} ${className ?? ''}`}>
			<button type="button" className={styles.pillFilledMain} onClick={onEdit}>
				<Funnel size={16} weight="regular" aria-hidden="true" />
				<span className={styles.pillFilledTextGroup}>
					<span className={styles.pillFilledLabel}>{label}</span>
					<span className={styles.pillFilledText}>{picks.slice(0, MAX_VISIBLE_PICKS).join(' · ')}</span>
				</span>
				{overflow > 0 && <span className={styles.overflow}>+{overflow}</span>}
			</button>
			<button type="button" className={styles.pillClear} aria-label={`Clear ${label} filter`} onClick={onClear}>
				<X size={12} weight="bold" aria-hidden="true" />
			</button>
		</div>
	);
}
