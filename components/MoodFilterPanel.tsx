'use client';

import { MOOD_AXES, MOOD_AXIS_LABELS, type MoodFilter } from '@/lib/watchlist';
import TonePairToggle from './TonePairToggle';
import styles from './MoodFilterPanel.module.css';

type MoodFilterPanelProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

export default function MoodFilterPanel({ filter, onChange }: MoodFilterPanelProps) {
	const pickedCount = MOOD_AXES.filter(axis => filter[axis] !== 0).length;

	const setAxis = (axis: (typeof MOOD_AXES)[number], value: -1 | 0 | 1) => {
		onChange({ ...filter, [axis]: value });
	};

	return (
		<section className={styles.section}>
			<div className={styles.heading}>
				<h3 className={styles.headingText}>Mood</h3>
				<span className={styles.pickedCount}>{pickedCount} picked</span>
			</div>
			<div className={styles.grid}>
				{MOOD_AXES.map(axis => (
					<TonePairToggle
						key={axis}
						legend={MOOD_AXIS_LABELS[axis].legend}
						negativeLabel={MOOD_AXIS_LABELS[axis].negative}
						positiveLabel={MOOD_AXIS_LABELS[axis].positive}
						value={filter[axis]}
						onChange={value => setAxis(axis, value)}
					/>
				))}
			</div>
		</section>
	);
}
