'use client';

import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { QUEUE_SORT_OPTIONS, type QueueSortMode } from '@/lib/watchlist';
import SearchField from './SearchField';
import SortMenu from './SortMenu';
import styles from './WatchlistSearchSortBar.module.css';

type WatchlistSearchSortBarProps = {
	searchQuery: string;
	onSearchChange: (value: string) => void;
	// The count before the search box narrows things further — folded into
	// the placeholder on mobile, where there's no room for a separate count.
	queueBeforeSearchCount: number;
	matchCount: number;
	totalCount: number;
	sortMode: QueueSortMode;
	onSortChange: (mode: QueueSortMode) => void;
	// Defaults to every QUEUE_SORT_OPTIONS — a caller passes a narrower list
	// to drop an option that doesn't make sense for it. WatchlistPanel drops
	// "Best match", which ranks by mood/genre match strength and no longer
	// filters by either.
	sortOptions?: typeof QUEUE_SORT_OPTIONS;
};

// Search box + "N of M films" count + sort menu, in one row — shared by the
// Watchlist dialog's list view and the returning-user landing page's results
// grid, which otherwise hand-rolled the same three controls independently.
// Unstyled chrome-wise beyond its own layout; a caller that wants the
// dialog's bleed-to-the-edges strip (border/background) wraps it in its own
// class rather than that living here, since the landing page wants neither.
export default function WatchlistSearchSortBar({
	searchQuery,
	onSearchChange,
	queueBeforeSearchCount,
	matchCount,
	totalCount,
	sortMode,
	onSortChange,
	sortOptions = QUEUE_SORT_OPTIONS,
}: WatchlistSearchSortBarProps) {
	// Below this width there's no room for both the search box and a separate
	// count — the count folds into the search placeholder instead.
	const isMobile = useMediaQuery('(max-width: 768px)');

	return (
		<div className={styles.toolbar}>
			<SearchField
				label="Search watchlist"
				value={searchQuery}
				onChange={onSearchChange}
				placeholder={isMobile ? `Search ${queueBeforeSearchCount} films` : 'Search by title or year'}
			/>
			<span className={styles.toolbarCount}>
				{matchCount} of {totalCount} films
			</span>
			<SortMenu label="Sort watchlist" options={sortOptions} selected={sortMode} onChange={onSortChange} />
		</div>
	);
}
