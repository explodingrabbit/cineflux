'use client';

import { useRef } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import type { MoodPoleCounts, ProviderCount, WatchlistFilters } from '@/lib/watchlist';
import DialogPanel from './DialogPanel';
import WatchlistFilterPanels from './WatchlistFilterPanels';

type WatchlistFiltersDialogProps = {
	isOpen: boolean;
	onClose: () => void;
	filters: WatchlistFilters;
	onFiltersChange: (change: Partial<WatchlistFilters>) => void;
	moodCounts: MoodPoleCounts;
	genreCounts: Array<{ name: string; count: number }>;
	providerCounts: ProviderCount[];
	matchCount: number;
	totalCount: number;
	unscoredCount: number;
};

// Opened from the landing page's "More filters" button. No "back"
// affordance, just the default close button.
export default function WatchlistFiltersDialog({
	isOpen,
	onClose,
	filters,
	onFiltersChange,
	moodCounts,
	genreCounts,
	providerCounts,
	matchCount,
	totalCount,
	unscoredCount,
}: WatchlistFiltersDialogProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const titleRef = useRef<HTMLHeadingElement>(null);

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title="Filter your watchlist"
			titleRef={titleRef}
		>
			<WatchlistFilterPanels
				filters={filters}
				onFiltersChange={onFiltersChange}
				moodCounts={moodCounts}
				genreCounts={genreCounts}
				providerCounts={providerCounts}
				matchCount={matchCount}
				totalCount={totalCount}
				unscoredCount={unscoredCount}
				onConfirm={() => dialogRef.current?.close()}
			/>
		</DialogPanel>
	);
}
