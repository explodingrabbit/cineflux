'use client';

import { FunnelIcon } from '@phosphor-icons/react';
import { EMPTY_MOOD_FILTER, isMoodFilterActive, type MoodFilter } from '@/lib/watchlist';
import Button from './Button';
import FilterSection from './FilterSection';
import MoodAxisToggleGrid from './MoodAxisToggleGrid';
import styles from './WatchlistMoodFilterBar.module.css';

type WatchlistMoodFilterBarProps = {
	moodFilter: MoodFilter;
	onChange: (filter: MoodFilter) => void;
	// Opens the full Watchlist dialog straight into its filters view (genre
	// and watch-provider panels included) — this bar only ever shows the
	// mood toggles, which it shares state with (see useWatchlistMoodFilter).
	onMoreFilters: () => void;
};

export default function WatchlistMoodFilterBar({ moodFilter, onChange, onMoreFilters }: WatchlistMoodFilterBarProps) {
	return (
		<FilterSection
			title="Filter your watchlist by mood"
			headingExtra={
				<div className={styles.actions}>
					<button
						type="button"
						className={styles.clear}
						disabled={!isMoodFilterActive(moodFilter)}
						onClick={() => onChange(EMPTY_MOOD_FILTER)}
					>
						Clear
					</button>
					<Button size="sm" icon={<FunnelIcon size={16} weight="regular" aria-hidden="true" />} onClick={onMoreFilters}>
						More filters
					</Button>
				</div>
			}
		>
			<MoodAxisToggleGrid filter={moodFilter} onChange={onChange} />
		</FilterSection>
	);
}
