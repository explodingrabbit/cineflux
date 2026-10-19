'use client';

import type { MoodFilter, MoodPoleCounts } from '@/lib/watchlist';
import FilterSection from './FilterSection';
import MoodAxisToggleGrid from './MoodAxisToggleGrid';

type WatchlistMoodFilterBarProps = {
	moodFilter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
	counts: MoodPoleCounts;
};

export default function WatchlistMoodFilterBar({ moodFilter, onChange, counts }: WatchlistMoodFilterBarProps) {
	return (
		<FilterSection title="Filter your watchlist by mood">
			<MoodAxisToggleGrid filter={moodFilter} onChange={onChange} counts={counts} />
		</FilterSection>
	);
}
