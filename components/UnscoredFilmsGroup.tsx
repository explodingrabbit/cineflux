'use client';

import { useId } from 'react';
import type { UpvotesState } from '@/lib/hooks/useUpvotes';
import type { WatchlistEntry, WatchlistFilters, WatchStatus } from '@/lib/watchlist';
import SectionHeader from './SectionHeader';
import WatchlistGrid from './WatchlistGrid';
import styles from './UnscoredFilmsGroup.module.css';

type UnscoredFilmsGroupProps = {
	entries: WatchlistEntry[];
	// Only picks each card's tags, as in the main grid.
	filters: WatchlistFilters;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
	// As in the main grid.
	statusByFilmId?: ReadonlyMap<number, WatchStatus>;
	upvotes?: UpvotesState;
};

// Films a mood pick can't match yet. Kept apart from the matches, never
// mixed into them, since there's no telling whether they fit.
export default function UnscoredFilmsGroup({ entries, filters, onStatusChange, statusByFilmId, upvotes }: UnscoredFilmsGroupProps) {
	const titleId = useId();
	const films = `film${entries.length === 1 ? '' : 's'}`;

	return (
		<section className={styles.group} aria-labelledby={titleId}>
			<SectionHeader
				eyebrow="Not scored yet"
				title={`${entries.length} ${films} without a mood score`}
				titleId={titleId}
				headingLevel={2}
				subtitle={`${entries.length === 1 ? 'It may or may not fit' : 'They may or may not fit'}. Scores are added in the background.`}
			/>
			<WatchlistGrid
				entries={entries}
				filters={filters}
				onStatusChange={onStatusChange}
				statusByFilmId={statusByFilmId}
				upvotes={upvotes}
			/>
		</section>
	);
}
