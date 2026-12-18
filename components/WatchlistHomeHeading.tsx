import type { ReactNode } from 'react';
import PageHeading from './PageHeading';
import ShareWatchlistButton from './ShareWatchlistButton';
import TextButton from './TextButton';

type WatchlistHomeHeadingProps = {
	unwatchedCount: number;
	// How many of the unwatched films the current filters leave, when there
	// are filters.
	filteredCount?: number;
	onJumpToSuggestions?: () => void;
	// Offers to share the visitor's list, when it has anything unwatched.
	canShare?: boolean;
};

// The returning visitor's "What to watch?" heading.
export default function WatchlistHomeHeading({ unwatchedCount, filteredCount, onJumpToSuggestions, canShare }: WatchlistHomeHeadingProps) {
	const unwatchedFilms = `unwatched film${unwatchedCount === 1 ? '' : 's'}`;
	const subtitle = filteredCount !== undefined
		? `${filteredCount} of ${unwatchedCount} ${unwatchedFilms}`
		: unwatchedCount === 0 ? 'Nothing unwatched on your list yet' : `${unwatchedCount} ${unwatchedFilms}`;

	let jumpLink: ReactNode;
	if (onJumpToSuggestions) {
		jumpLink = <TextButton onClick={onJumpToSuggestions}>Jump to suggestions</TextButton>;
	}

	let shareButton: ReactNode;
	if (canShare && unwatchedCount > 0) {
		shareButton = <ShareWatchlistButton />;
	}

	return <PageHeading title="What to watch?" subtitle={subtitle} subtitleAside={jumpLink} titleAside={shareButton} />;
}
