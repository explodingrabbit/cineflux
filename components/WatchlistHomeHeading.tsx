import PageHeading from './PageHeading';

type WatchlistHomeHeadingProps = {
	unwatchedCount: number;
	// How many of the unwatched films the current filters leave, when there
	// are filters.
	filteredCount?: number;
};

// The returning visitor's "What to watch?" heading.
export default function WatchlistHomeHeading({ unwatchedCount, filteredCount }: WatchlistHomeHeadingProps) {
	const unwatchedFilms = `unwatched film${unwatchedCount === 1 ? '' : 's'}`;
	const subtitle = filteredCount !== undefined
		? `${filteredCount} of ${unwatchedCount} ${unwatchedFilms}`
		: unwatchedCount === 0 ? 'Nothing unwatched on your list yet' : `${unwatchedCount} ${unwatchedFilms}`;

	return <PageHeading title="What to watch?" subtitle={subtitle} />;
}
