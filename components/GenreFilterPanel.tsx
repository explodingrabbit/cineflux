'use client';

import { useState } from 'react';
import type { GenreFilter } from '@/lib/watchlist';
import GenreChip from './GenreChip';
import styles from './GenreFilterPanel.module.css';

type GenreFilterPanelProps = {
	genreCounts: Array<{ name: string; count: number }>;
	selected: GenreFilter;
	onChange: (genres: GenreFilter) => void;
};

// Keeps the sheet short by default and leaves room for more facets later —
// the rest are one tap away behind "+N more" rather than always shown.
const VISIBLE_COUNT = 8;

export default function GenreFilterPanel({ genreCounts, selected, onChange }: GenreFilterPanelProps) {
	// Starts expanded if a genre already picked (e.g. from before the sheet
	// was last reopened) would otherwise be hidden — a selected chip should
	// never be invisible behind "+N more" with no sign it's active. Only
	// checked on mount: once open, "+N more" is a one-way reveal, not
	// something that should collapse again as picks change.
	const [showAll, setShowAll] = useState(() =>
		selected.some(name => !genreCounts.slice(0, VISIBLE_COUNT).some(genre => genre.name === name))
	);
	const visible = showAll ? genreCounts : genreCounts.slice(0, VISIBLE_COUNT);
	const hiddenCount = genreCounts.length - VISIBLE_COUNT;

	const toggle = (name: string) => {
		onChange(selected.includes(name) ? selected.filter(g => g !== name) : [...selected, name]);
	};

	if (genreCounts.length === 0) return null;

	return (
		<section className={styles.section}>
			<div className={styles.heading}>
				<h3 className={styles.headingText}>Genre</h3>
				<span className={styles.pickedCount}>{selected.length} picked</span>
			</div>
			<div className={styles.grid}>
				{visible.map(genre => (
					<GenreChip
						key={genre.name}
						name={genre.name}
						count={genre.count}
						selected={selected.includes(genre.name)}
						onToggle={() => toggle(genre.name)}
					/>
				))}
				{!showAll && hiddenCount > 0 && (
					<button type="button" className={styles.moreChip} onClick={() => setShowAll(true)}>
						+ {hiddenCount} more
					</button>
				)}
			</div>
		</section>
	);
}
