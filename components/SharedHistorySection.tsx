'use client';

import { useEffect } from 'react';
import { removeEntry, useSharedHistory, type SharedHistoryEntry } from '@/lib/hooks/useSharedHistory';
import { useShareLink } from '@/lib/watchlist/shareLink';
import PosterStackCard from './PosterStackCard';
import SectionHeader from './SectionHeader';
import styles from './SharedHistorySection.module.css';

const DAY_MS = 24 * 60 * 60 * 1000;
const relativeTime = new Intl.RelativeTimeFormat('en-AU', { numeric: 'auto' });

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// Counted in calendar days, so a visit late last night reads "yesterday".
const viewedAgo = (viewedAt: string, now: Date): string => {
	const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(new Date(viewedAt))) / DAY_MS));
	if (days < 7) return relativeTime.format(-days, 'day');
	if (days < 30) return relativeTime.format(-Math.floor(days / 7), 'week');
	if (days < 365) return relativeTime.format(-Math.max(1, Math.round(days / 30)), 'month');
	return relativeTime.format(-Math.floor(days / 365), 'year');
};

const detailFor = (entry: SharedHistoryEntry, now: Date) => {
	const films = entry.filmCount === 1 ? '1 film' : `${entry.filmCount} films`;
	return `${films} · viewed ${viewedAgo(entry.viewedAt, now)}`;
};

// Shared watchlists this browser has viewed, newest first, as they were on
// the last visit. The viewer's own link is left out, using only a share link
// already looked up by the Share button, so this adds no request of its own.
export default function SharedHistorySection() {
	const entries = useSharedHistory();
	const ownShareId = useShareLink()?.shareId;

	useEffect(() => {
		if (ownShareId) removeEntry(ownShareId);
	}, [ownShareId, entries]);

	const shown = entries.filter(entry => entry.shareId !== ownShareId);
	if (shown.length === 0) return null;

	const now = new Date();

	return (
		<section className={styles.section} aria-labelledby="shared-history-heading">
			<div className={styles.header}>
				<SectionHeader
					eyebrow="Shared with you"
					title="Watchlists you’ve viewed"
					titleId="shared-history-heading"
					headingLevel={2}
				/>
			</div>
			<p className={styles.explanation}>Saved in this browser only.</p>
			<ul className={styles.cards}>
				{shown.map(entry => (
					<li key={entry.shareId} className={styles.item}>
						<PosterStackCard
							href={`/shared/${entry.shareId}`}
							title={entry.name || 'A shared watchlist'}
							detail={detailFor(entry, now)}
							posterPaths={entry.posterPaths}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}
