'use client';

import { Funnel, X } from '@phosphor-icons/react';
import { MOOD_AXES, MOOD_AXIS_LABELS, type MoodFilter } from '@/lib/watchlist';
import styles from './FilterSummaryPill.module.css';

type FilterSummaryPillProps = {
	filter: MoodFilter;
	onEdit: () => void;
	onClear: () => void;
};

const MAX_VISIBLE_PICKS = 3;

export default function FilterSummaryPill({ filter, onEdit, onClear }: FilterSummaryPillProps) {
	const picks = MOOD_AXES.filter(axis => filter[axis] !== 0).map(axis =>
		filter[axis] === -1 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive
	);

	if (picks.length === 0) {
		return (
			<button type="button" className={styles.pill} onClick={onEdit}>
				<Funnel size={16} weight="regular" aria-hidden="true" />
				What to watch?
			</button>
		);
	}

	const overflow = picks.length - MAX_VISIBLE_PICKS;

	return (
		<div className={styles.pillFilled}>
			<button type="button" className={styles.pillFilledMain} onClick={onEdit}>
				<Funnel size={16} weight="regular" aria-hidden="true" />
				<span className={styles.pillFilledText}>{picks.slice(0, MAX_VISIBLE_PICKS).join(' · ')}</span>
				{overflow > 0 && <span className={styles.overflow}>+{overflow}</span>}
			</button>
			<button type="button" className={styles.pillClear} aria-label="Clear mood filters" onClick={onClear}>
				<X size={12} weight="bold" aria-hidden="true" />
			</button>
		</div>
	);
}
