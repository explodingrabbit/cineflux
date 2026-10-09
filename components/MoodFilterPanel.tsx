'use client';

import type { MoodFilter } from '@/lib/watchlist';
import FilterSection from './FilterSection';
import MoodAxisToggleGrid from './MoodAxisToggleGrid';

type MoodFilterPanelProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

export default function MoodFilterPanel({ filter, onChange }: MoodFilterPanelProps) {
	return (
		<FilterSection title="Mood">
			<MoodAxisToggleGrid filter={filter} onChange={onChange} />
		</FilterSection>
	);
}
