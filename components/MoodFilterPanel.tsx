'use client';

import type { MoodFilter, MoodPoleCounts } from '@/lib/watchlist';
import FilterSection from './FilterSection';
import MoodAxisToggleGrid from './MoodAxisToggleGrid';

type MoodFilterPanelProps = {
	filter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
	counts: MoodPoleCounts;
};

export default function MoodFilterPanel({ filter, onChange, counts }: MoodFilterPanelProps) {
	return (
		<FilterSection title="Mood" anchor="mood">
			<MoodAxisToggleGrid filter={filter} onChange={onChange} counts={counts} />
		</FilterSection>
	);
}
