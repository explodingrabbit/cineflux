'use client';

import { useWatchlist, useWatchlistMoodFilter } from '@/lib/watchlist';
import { useWatchlistPanel } from '@/lib/hooks/useWatchlistPanel';
import PageHeading from './PageHeading';
import WatchlistMoodFilterBar from './WatchlistMoodFilterBar';
import WatchlistResultsSection from './WatchlistResultsSection';

// The landing page for a returning visitor — someone who's already saved
// something to their watchlist. Rendered at '/' by app/page.tsx's
// dispatcher, which only mounts this once watchlist.length > 0, so this
// component doesn't need its own empty-watchlist guard.
export default function ReturningUserHome() {
	const { watchlist } = useWatchlist();
	const [moodFilter, setMoodFilter] = useWatchlistMoodFilter();
	const { open: openWatchlistPanel } = useWatchlistPanel();

	return (
		<>
			<PageHeading
				title="What to watch?"
				subtitle={`${watchlist.length} film${watchlist.length === 1 ? '' : 's'} on your watchlist`}
			/>
			{/* A real DOM wrapper, not a Fragment — keeps WatchlistMoodFilterBar's
			    FilterSection the first child of ITS parent, so its :first-child
			    rule still strips its top border/margin even though PageHeading
			    now comes before it in <main>. */}
			<div>
				<WatchlistMoodFilterBar
					moodFilter={moodFilter}
					onChange={setMoodFilter}
					onMoreFilters={() => openWatchlistPanel('filters')}
				/>
				<WatchlistResultsSection watchlist={watchlist} moodFilter={moodFilter} />
			</div>
		</>
	);
}
