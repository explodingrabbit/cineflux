'use client';

import { useId } from 'react';
import type { WatchlistEntry, WatchlistFilters, WatchStatus } from '@/lib/watchlist';
import SectionHeader from './SectionHeader';
import TextButton from './TextButton';
import WatchlistGrid from './WatchlistGrid';
import styles from './UnscoredFilmsGroup.module.css';

type UnscoredFilmsGroupProps = {
	entries: WatchlistEntry[];
	// Only picks each card's tags, as in the main grid.
	filters: WatchlistFilters;
	onHide: () => void;
	onStatusChange: (entry: WatchlistEntry, next: WatchStatus | undefined) => void;
};

// Films a mood pick can't match yet. Kept apart from the matches, never
// mixed into them, since there's no telling whether they fit.
export default function UnscoredFilmsGroup({ entries, filters, onHide, onStatusChange }: UnscoredFilmsGroupProps) {
	const titleId = useId();
	const films = `film${entries.length === 1 ? '' : 's'}`;

	return (
		<section className={styles.group} aria-labelledby={titleId}>
			<div className={styles.header}>
				<SectionHeader
					eyebrow="Not scored yet"
					title={`${entries.length} ${films} without a mood score`}
					titleId={titleId}
					headingLevel={2}
					subtitle={`${entries.length === 1 ? 'It may or may not fit' : 'They may or may not fit'}. Scores are added in the background.`}
				/>
				<TextButton onClick={onHide}>Hide {entries.length === 1 ? 'it' : 'them'}</TextButton>
			</div>
			<WatchlistGrid
				entries={entries}
				filters={filters}
				caption="Mood not scored"
				onStatusChange={onStatusChange}
			/>
		</section>
	);
}
