'use client';

import type { Icon } from '@phosphor-icons/react';
import { MOOD_AXIS_ICONS } from '@/lib/tone/icons';
import { MOOD_AXES, MOOD_AXIS_LABELS, type MoodAxis, type MoodFilter } from '@/lib/watchlist';
import TonePairToggle from './TonePairToggle';
import styles from './MoodAxisToggleGrid.module.css';

const renderMoodIcon = (MoodIcon: Icon) => <MoodIcon size={32} weight="light" aria-hidden="true" />;

type MoodAxisToggleGridProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

// The 6 mood-axis toggle pairs alone, with no heading of their own — each
// caller supplies its own.
export default function MoodAxisToggleGrid({ filter, onChange }: MoodAxisToggleGridProps) {
	const setAxis = (axis: MoodAxis, value: -1 | 0 | 1) => {
		onChange({ ...filter, [axis]: value });
	};

	return (
		<div className={styles.grid}>
			{MOOD_AXES.map(axis => (
				<TonePairToggle
					key={axis}
					legend={MOOD_AXIS_LABELS[axis].legend}
					negativeLabel={MOOD_AXIS_LABELS[axis].negative}
					positiveLabel={MOOD_AXIS_LABELS[axis].positive}
					negativeIcon={renderMoodIcon(MOOD_AXIS_ICONS[axis].negative)}
					positiveIcon={renderMoodIcon(MOOD_AXIS_ICONS[axis].positive)}
					value={filter[axis]}
					onChange={value => setAxis(axis, value)}
				/>
			))}
		</div>
	);
}
