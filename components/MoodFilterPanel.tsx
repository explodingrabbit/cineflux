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
import FilterSection from './FilterSection';
import TonePairToggle from './TonePairToggle';
import styles from './MoodFilterPanel.module.css';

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

type MoodFilterPanelProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

export default function MoodFilterPanel({ filter, onChange }: MoodFilterPanelProps) {
	const setAxis = (axis: (typeof MOOD_AXES)[number], value: -1 | 0 | 1) => {
		onChange({ ...filter, [axis]: value });
	};

	return (
		<FilterSection title="Mood">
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
		</FilterSection>
	);
}
