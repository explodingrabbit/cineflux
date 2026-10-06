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

// A standalone counterpart to the Watchlist dialog's own filters view, for
// callers that aren't that dialog — currently just the returning-user
// landing page's "More filters" button. Same three panels (via the shared
// WatchlistFilterPanels), but its own independently-opened dialog rather
// than a view switch inside the globally-mounted WatchlistPanel, and no
// "back to the watchlist list" affordance, since this dialog has no such
// list to go back to — just the default close button.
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
