'use client';

import { FunnelIcon } from '@phosphor-icons/react';
import {
	EMPTY_MOOD_FILTER,
	joinWithOr,
	pickedMoodLabels,
	pickedProviderNames,
	type GenreFilter,
	type MoodFilter,
	type ProviderCount,
	type ProviderFilter,
} from '@/lib/watchlist';
import Button from './Button';
import FilterControls from './FilterControls';
import styles from './WatchlistFilterBar.module.css';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';

type WatchlistFilterBarProps = {
	moodFilter: MoodFilter;
	onMoodChange: (filter: MoodFilter) => void;
	genreFilter: GenreFilter;
	onGenreChange: (filter: GenreFilter) => void;
	providerFilter: ProviderFilter;
	onProviderChange: (filter: ProviderFilter) => void;
	providerCounts: ProviderCount[];
	hasActiveFilters: boolean;
	onClearAll: () => void;
	onOpenFilters: () => void;
};

// The landing page's inline filtering: the mood toggles, a summary of every
// active filter, and Clear / More filters (which opens WatchlistFiltersDialog).
// A Fragment, so its two rows sit directly in the caller's own layout.
export default function WatchlistFilterBar({
	moodFilter,
	onMoodChange,
	genreFilter,
	onGenreChange,
	providerFilter,
	onProviderChange,
	providerCounts,
	hasActiveFilters,
	onClearAll,
	onOpenFilters,
}: WatchlistFilterBarProps) {
	return (
		<>
			<div className={styles.moodBarWrapper}>
				<WatchlistMoodFilterBar moodFilter={moodFilter} onChange={onMoodChange} />
			</div>
			<div className={styles.filterBar}>
				{hasActiveFilters && (
					<FilterControls
						facets={[
							{
								key: 'mood',
								label: 'Mood',
								picks: pickedMoodLabels(moodFilter),
								join: labels => labels.join(' · '),
								onEdit: onOpenFilters,
								onClear: () => onMoodChange(EMPTY_MOOD_FILTER)
							},
							{
								key: 'genre',
								label: 'Genre',
								picks: genreFilter,
								join: joinWithOr,
								onEdit: onOpenFilters,
								onClear: () => onGenreChange([]),
							},
							{
								key: 'providers',
								label: 'Watch providers',
								picks: pickedProviderNames(providerFilter, providerCounts),
								join: joinWithOr,
								onEdit: onOpenFilters,
								// Switches filtering off without forgetting which providers
								// were picked — same "remembered independently of enabled"
								// behavior as ProviderFilterPanel's own switch (see
								// plans/filter-by-provider.md), not a provider-filter reset.
								onClear: () => onProviderChange({ ...providerFilter, enabled: false }),
							},
						]}
					/>
				)}
				{/* Hidden on mobile (see WatchlistFilterBar.module.css) — the fixed
				    bottom bar (WatchlistMobileFilterBar) is that viewport's own
				    entry point into the filters dialog instead. */}
				<div className={styles.actions}>
					<button
						type="button"
						className={styles.clear}
						disabled={!hasActiveFilters}
						onClick={onClearAll}
					>
						Clear
					</button>
					<Button size="sm" icon={<FunnelIcon size={16} weight="regular" aria-hidden="true" />} onClick={onOpenFilters}>
						More filters
					</Button>
				</div>
			</div>
		</>
	);
}
