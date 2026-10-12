'use client';

import { WaveSineIcon } from '@phosphor-icons/react';
import { isMoodFilterActive, pickedMoodLabels, type MoodFilter } from '@/lib/watchlist';
import Button from './Button';
import styles from './WatchlistMobileFilterBar.module.css';

type WatchlistMobileFilterBarProps = {
	moodFilter: MoodFilter;
	onOpenFilters: () => void;
};

const MOOD_HINT = 'Slow burn or fast paced? Bleak or uplifting?';

// Mobile stand-in for the mood toggle grid shown inline on wider viewports
// (see WatchlistMoodFilterBar, hidden below 768px by
// WatchlistFilterBar.module.css) — a fixed bottom bar instead, opening the
// same standalone WatchlistFiltersDialog "More filters" does elsewhere, since
// the full grid has no room on a phone.
export default function WatchlistMobileFilterBar({ moodFilter, onOpenFilters }: WatchlistMobileFilterBarProps) {
	const subtitle = isMoodFilterActive(moodFilter) ? pickedMoodLabels(moodFilter).join(' · ') : MOOD_HINT;

	return (
		<div className={styles.bar}>
			<Button
				commit
				fullWidth
				icon={<WaveSineIcon size={20} weight="regular" aria-hidden="true" className={styles.moodIcon} />}
				onClick={onOpenFilters}
			>
				<span className={styles.moodText}>
					<span className={styles.moodTitle}>Set the mood</span>
					<span className={styles.moodSubtitle}>{subtitle}</span>
				</span>
			</Button>
		</div>
	);
}
