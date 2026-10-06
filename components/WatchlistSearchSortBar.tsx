'use client';

import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { QUEUE_SORT_OPTIONS, type QueueSortMode } from '@/lib/watchlist';
import SearchField from './SearchField';
import SortMenu from './SortMenu';
import styles from './WatchlistSearchSortBar.module.css';

type WatchlistSearchSortBarProps = {
	// Must be unique per mounted instance — the Watchlist dialog is globally
	// mounted, so a caller rendering this alongside it (e.g. the returning-
	// user landing page) needs its own id to avoid a duplicate DOM id.
	id: string;
	searchQuery: string;
	onSearchChange: (value: string) => void;
	// The count before the search box narrows things further — folded into
	// the placeholder on mobile, where there's no room for a separate count.
	queueBeforeSearchCount: number;
	matchCount: number;
	totalCount: number;
	sortMode: QueueSortMode;
	onSortChange: (mode: QueueSortMode) => void;
};

// Search box + "N of M films" count + sort menu, in one row — shared by the
// Watchlist dialog's list view and the returning-user landing page's results
// grid, which otherwise hand-rolled the same three controls independently.
// Unstyled chrome-wise beyond its own layout; a caller that wants the
// dialog's bleed-to-the-edges strip (border/background) wraps it in its own
// class rather than that living here, since the landing page wants neither.
export default function WatchlistSearchSortBar({
	id,
	searchQuery,
	onSearchChange,
	queueBeforeSearchCount,
	matchCount,
	totalCount,
	sortMode,
	onSortChange,
}: WatchlistSearchSortBarProps) {
	// Below this width there's no room for both the search box and a separate
	// count — the count folds into the search placeholder instead.
	const isMobile = useMediaQuery('(max-width: 768px)');

	return (
		<div className={styles.toolbar}>
			<SearchField
				id={id}
				label="Search watchlist"
				value={searchQuery}
				onChange={onSearchChange}
				placeholder={isMobile ? `Search ${queueBeforeSearchCount} films` : 'Search by title or year'}
			/>
			<span className={styles.toolbarCount}>
				{matchCount} of {totalCount} films
			</span>
			<SortMenu label="Sort watchlist" options={QUEUE_SORT_OPTIONS} selected={sortMode} onChange={onSortChange} />
		</div>
	);
}
