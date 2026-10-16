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
import type { MoodAxis } from './index';

// Purely decorative — the pole labels already carry the meaning, so callers
// hide these from assistive tech.
export const MOOD_AXIS_ICONS: Record<MoodAxis, { negative: Icon; positive: Icon }> = {
	energy: { negative: HourglassIcon, positive: LightningIcon },
	impact: { negative: CloudRainIcon, positive: SunIcon },
	world: { negative: AnchorIcon, positive: SparkleIcon },
	stimulus: { negative: LeafIcon, positive: PaintBrushIcon },
	tone: { negative: HeartIcon, positive: SmileyWinkIcon },
	logic: { negative: PathIcon, positive: SpiralIcon },
};
