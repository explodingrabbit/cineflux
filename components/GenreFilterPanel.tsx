'use client';

import { filterSectionId, type GenreFilter } from '@/lib/watchlist';
import { useRevealList } from '@/lib/hooks/useRevealList';
import FilterSection from './FilterSection';
import FilterChip from './FilterChip';
import RevealMoreButton from './RevealMoreButton';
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
	const { visible, hiddenCount, reveal } = useRevealList(
		genreCounts,
		genre => selected.includes(genre.name),
		VISIBLE_COUNT
	);

	const toggle = (name: string) => {
		onChange(selected.includes(name) ? selected.filter(g => g !== name) : [...selected, name]);
	};

	if (genreCounts.length === 0) return null;

	return (
		<FilterSection title="Genre" id={filterSectionId('genre')}>
			<div className={styles.grid}>
				{visible.map(genre => (
					<FilterChip
						key={genre.name}
						label={genre.name}
						count={genre.count}
						selected={selected.includes(genre.name)}
						onClick={() => toggle(genre.name)}
					/>
				))}
				<RevealMoreButton hiddenCount={hiddenCount} onClick={reveal} />
			</div>
		</FilterSection>
	);
}
