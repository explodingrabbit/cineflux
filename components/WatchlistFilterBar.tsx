'use client';

import { FunnelIcon } from '@phosphor-icons/react';
import {
	clearedFilters,
	EMPTY_GENRE_FILTER,
	EMPTY_MOOD_FILTER,
	isAnyFilterActive,
	joinWithOr,
	pickedMoodLabels,
	pickedProviderNames,
	type ProviderCount,
	type WatchlistFilters,
} from '@/lib/watchlist';
import Button from './Button';
import FilterControls from './FilterControls';
import styles from './WatchlistFilterBar.module.css';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';

type WatchlistFilterBarProps = {
	filters: WatchlistFilters;
	onFiltersChange: (change: Partial<WatchlistFilters>) => void;
	providerCounts: ProviderCount[];
	onOpenFilters: () => void;
};

// The landing page's inline filtering: the mood toggles, a summary of every
// active filter, and Clear / More filters (which opens the filters dialog).
// A Fragment, so its two rows sit directly in the caller's own layout.
export default function WatchlistFilterBar({ filters, onFiltersChange, providerCounts, onOpenFilters }: WatchlistFilterBarProps) {
	const hasActiveFilters = isAnyFilterActive(filters);

	return (
		<>
			<div className={styles.moodBarWrapper}>
				<WatchlistMoodFilterBar moodFilter={filters.mood} onChange={mood => onFiltersChange({ mood })} />
			</div>
			<div className={styles.filterBar}>
				{hasActiveFilters && (
					<FilterControls
						facets={[
							{
								key: 'mood',
								label: 'Mood',
								picks: pickedMoodLabels(filters.mood),
								join: labels => labels.join(' · '),
								onEdit: onOpenFilters,
								onClear: () => onFiltersChange({ mood: EMPTY_MOOD_FILTER }),
							},
							{
								key: 'genre',
								label: 'Genre',
								picks: filters.genre,
								join: joinWithOr,
								onEdit: onOpenFilters,
								onClear: () => onFiltersChange({ genre: EMPTY_GENRE_FILTER }),
							},
							{
								key: 'providers',
								label: 'Watch providers',
								picks: pickedProviderNames(filters.provider, providerCounts),
								join: joinWithOr,
								onEdit: onOpenFilters,
								// Switches filtering off without forgetting which providers
								// were picked, rather than resetting the provider filter.
								onClear: () => onFiltersChange({ provider: { ...filters.provider, enabled: false } }),
							},
						]}
					/>
				)}
				{/* Hidden on mobile, where a fixed bottom bar opens the filters
				    dialog instead. */}
				<div className={styles.actions}>
					<button
						type="button"
						className={styles.clear}
						disabled={!hasActiveFilters}
						onClick={() => onFiltersChange(clearedFilters(filters))}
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
