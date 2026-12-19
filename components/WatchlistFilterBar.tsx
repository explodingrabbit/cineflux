'use client';

import { FunnelIcon } from '@phosphor-icons/react';
import {
	clearedFilters,
	FILTER_FACETS,
	isAnyFilterActive,
	type MoodPoleCounts,
	type FiltersDialogStart,
	type ProviderCount,
	type WatchlistFilters,
} from '@/lib/watchlist';
import Button from './Button';
import FilterControls from './FilterControls';
import TextButton from './TextButton';
import styles from './WatchlistFilterBar.module.css';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';

type WatchlistFilterBarProps = {
	filters: WatchlistFilters;
	onFiltersChange: (change: Partial<WatchlistFilters>) => void;
	moodCounts: MoodPoleCounts;
	providerCounts: ProviderCount[];
	onOpenFilters: (startAt?: FiltersDialogStart) => void;
};

// The landing page's inline filtering: the mood toggles, a summary of every
// active filter (each opening the filters dialog at its own section), and
// Clear plus a button that opens the dialog at Genre.
// A Fragment, so its two rows sit directly in the caller's own layout.
export default function WatchlistFilterBar({ filters, onFiltersChange, moodCounts, providerCounts, onOpenFilters }: WatchlistFilterBarProps) {
	const hasActiveFilters = isAnyFilterActive(filters);

	return (
		<>
			<div className={styles.moodBarWrapper}>
				<WatchlistMoodFilterBar moodFilter={filters.mood} onChange={mood => onFiltersChange({ mood })} counts={moodCounts} />
			</div>
			<div className={styles.filterBar}>
				{hasActiveFilters && (
					<FilterControls
						facets={FILTER_FACETS.map(facet => ({
							key: facet.key,
							label: facet.label,
							picks: facet.pickedLabels(filters, providerCounts),
							onEdit: () => onOpenFilters(facet.key),
							onClear: () => onFiltersChange(facet.clear(filters)),
						}))}
					/>
				)}
				{/* Hidden on mobile, where a fixed bottom bar opens the filters
				    dialog instead. */}
				<div className={styles.actions}>
					<TextButton disabled={!hasActiveFilters} onClick={() => onFiltersChange(clearedFilters(filters))}>
						Clear
					</TextButton>
					<Button size="sm" icon={<FunnelIcon size={16} weight="regular" aria-hidden="true" />} onClick={() => onOpenFilters('genre')}>
						Filter by genre/watch provider
					</Button>
				</div>
			</div>
		</>
	);
}
