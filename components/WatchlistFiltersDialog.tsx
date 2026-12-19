'use client';

import { useEffect, useRef } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import type { FiltersDialogStart, MoodPoleCounts, ProviderCount, WatchlistFilters } from '@/lib/watchlist';
import DialogPanel from './DialogPanel';
import WatchlistFilterPanels from './WatchlistFilterPanels';

type WatchlistFiltersDialogProps = {
	isOpen: boolean;
	startAt: FiltersDialogStart;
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

// No "back" affordance, just the default close button.
export default function WatchlistFiltersDialog({
	isOpen,
	startAt,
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

	// Runs after showModal(), which focuses the first control at the top of
	// the sheet; focus moves too, so Tab carries on from the section in view.
	useEffect(() => {
		if (!isOpen || startAt === 'top') return;
		const section = dialogRef.current?.querySelector<HTMLElement>(`[data-filter-section="${startAt}"]`);
		if (!section) return;
		section.scrollIntoView({ block: 'start' });
		section.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
	}, [isOpen, startAt, dialogRef]);

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title="Filter watchlist"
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
