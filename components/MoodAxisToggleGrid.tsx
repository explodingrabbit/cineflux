'use client';

import {
	AnchorIcon,
	CloudRainIcon,
	HeartIcon,
	HourglassIcon,
	LeafIcon,
	LightningIcon,
	PaintBrushIcon,
	PathIcon,
	SmileyWinkIcon,
	SparkleIcon,
	SpiralIcon,
	SunIcon,
	type Icon,
} from '@phosphor-icons/react';
import { MOOD_AXES, MOOD_AXIS_LABELS, type MoodAxis, type MoodFilter } from '@/lib/watchlist';
import TonePairToggle from './TonePairToggle';
import styles from './MoodAxisToggleGrid.module.css';

// Icon per axis pole, purely decorative — the labels already carry the
// meaning, so these are hidden from assistive tech (see renderMoodIcon).
const MOOD_AXIS_ICONS: Record<MoodAxis, { negative: Icon; positive: Icon }> = {
	energy: { negative: HourglassIcon, positive: LightningIcon },
	impact: { negative: CloudRainIcon, positive: SunIcon },
	world: { negative: AnchorIcon, positive: SparkleIcon },
	stimulus: { negative: LeafIcon, positive: PaintBrushIcon },
	tone: { negative: HeartIcon, positive: SmileyWinkIcon },
	logic: { negative: PathIcon, positive: SpiralIcon },
};

const renderMoodIcon = (MoodIcon: Icon) => <MoodIcon size={32} weight="light" aria-hidden="true" />;

type MoodAxisToggleGridProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

// The 6 mood-axis toggle pairs alone, with no heading of their own — shared
// by MoodFilterPanel (which wraps it in the dialog's "Mood" FilterSection)
// and the landing page's mood filter bar (which wraps it in its own
// "Filter your watchlist by mood" heading instead).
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
