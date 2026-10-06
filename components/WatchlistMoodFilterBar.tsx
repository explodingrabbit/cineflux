'use client';

import type { MoodFilter } from '@/lib/watchlist';
import FilterSection from './FilterSection';
import MoodAxisToggleGrid from './MoodAxisToggleGrid';

type WatchlistMoodFilterBarProps = {
	moodFilter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
};

export default function WatchlistMoodFilterBar({ moodFilter, onChange }: WatchlistMoodFilterBarProps) {
	return (
		<FilterSection title="Filter your watchlist by mood">
			<MoodAxisToggleGrid filter={moodFilter} onChange={onChange} />
		</FilterSection>
	);
}
