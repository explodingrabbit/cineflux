'use client';

import { useRef } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import type { GenreFilter, MoodFilter, ProviderCount, ProviderFilter } from '@/lib/watchlist';
import DialogPanel from './DialogPanel';
import WatchlistFilterPanels from './WatchlistFilterPanels';

type WatchlistFiltersDialogProps = {
	isOpen: boolean;
	onClose: () => void;
	moodFilter: MoodFilter;
	onMoodChange: (filter: MoodFilter) => void;
	genreFilter: GenreFilter;
	onGenreChange: (filter: GenreFilter) => void;
	genreCounts: Array<{ name: string; count: number }>;
	providerFilter: ProviderFilter;
	onProviderChange: (filter: ProviderFilter) => void;
	providerCounts: ProviderCount[];
	matchCount: number;
	totalCount: number;
};

// Opened from the returning-user landing page's "More filters" button — the
// only mood/genre/provider filtering UI left in the app (the globally-
// mounted WatchlistPanel just searches and sorts the whole watchlist now).
// No "back" affordance, just the default close button.
export default function WatchlistFiltersDialog({
	isOpen,
	onClose,
	moodFilter,
	onMoodChange,
	genreFilter,
	onGenreChange,
	genreCounts,
	providerFilter,
	onProviderChange,
	providerCounts,
	matchCount,
	totalCount,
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
				moodFilter={moodFilter}
				onMoodChange={onMoodChange}
				genreFilter={genreFilter}
				onGenreChange={onGenreChange}
				genreCounts={genreCounts}
				providerFilter={providerFilter}
				onProviderChange={onProviderChange}
				providerCounts={providerCounts}
				matchCount={matchCount}
				totalCount={totalCount}
				onConfirm={() => dialogRef.current?.close()}
			/>
		</DialogPanel>
	);
}
