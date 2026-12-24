'use client';

import { ArrowFatLinesUpIcon } from '@phosphor-icons/react';
import { useIsMobile } from '@/lib/hooks/useMediaQuery';
import { QUEUE_SORT_OPTIONS, type QueueSortMode } from '@/lib/watchlist';
import Button from './Button';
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
	// to drop an option that doesn't make sense for it.
	sortOptions?: typeof QUEUE_SORT_OPTIONS;
	// The "Upvoted first" toggle, shown only when onGroupByUpvotesChange is
	// given.
	isGroupedByUpvotes?: boolean;
	onGroupByUpvotesChange?: (grouped: boolean) => void;
};

// Search box + "N of M films" count + sort menu, in one row. Unstyled
// chrome-wise beyond its own layout; a caller that wants a bleed-to-the-edges
// strip (border/background) wraps it in its own class.
export default function WatchlistSearchSortBar({
	searchQuery,
	onSearchChange,
	queueBeforeSearchCount,
	matchCount,
	totalCount,
	sortMode,
	onSortChange,
	sortOptions = QUEUE_SORT_OPTIONS,
	isGroupedByUpvotes = false,
	onGroupByUpvotesChange,
}: WatchlistSearchSortBarProps) {
	// Below this width there's no room for both the search box and a separate
	// count — the count folds into the search placeholder instead.
	const isMobile = useIsMobile();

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
			{onGroupByUpvotesChange && (
				<Button
					icon={<ArrowFatLinesUpIcon size={16} weight={isGroupedByUpvotes ? 'fill' : 'regular'} aria-hidden="true" />}
					isActive={isGroupedByUpvotes}
					size="sm"
					iconOnlyOnMobile
					onClick={() => onGroupByUpvotesChange(!isGroupedByUpvotes)}
				>
					Upvoted first
				</Button>
			)}
		</div>
	);
}
