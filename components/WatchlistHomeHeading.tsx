import type { ReactNode } from 'react';
import PageHeading from './PageHeading';
import TextButton from './TextButton';

type WatchlistHomeHeadingProps = {
	unwatchedCount: number;
	// How many of the unwatched films the current filters leave, when there
	// are filters.
	filteredCount?: number;
	onJumpToSuggestions?: () => void;
};

// The returning visitor's "What to watch?" heading.
export default function WatchlistHomeHeading({ unwatchedCount, filteredCount, onJumpToSuggestions }: WatchlistHomeHeadingProps) {
	const unwatchedFilms = `unwatched film${unwatchedCount === 1 ? '' : 's'}`;
	const subtitle = filteredCount !== undefined
		? `${filteredCount} of ${unwatchedCount} ${unwatchedFilms}`
		: unwatchedCount === 0 ? 'Nothing unwatched on your list yet' : `${unwatchedCount} ${unwatchedFilms}`;

	let jumpLink: ReactNode;
	if (onJumpToSuggestions) {
		jumpLink = <TextButton onClick={onJumpToSuggestions}>Jump to suggestions</TextButton>;
	}

	return <PageHeading title="What to watch?" subtitle={subtitle} subtitleAside={jumpLink} />;
}
