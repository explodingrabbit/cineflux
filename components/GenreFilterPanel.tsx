'use client';

import { filterSectionId, type GenreFilter } from '@/lib/watchlist';
import FilterSection from './FilterSection';
import FilterChip from './FilterChip';
import styles from './GenreFilterPanel.module.css';

type GenreFilterPanelProps = {
	genreCounts: Array<{ name: string; count: number }>;
	selected: GenreFilter;
	onChange: (genres: GenreFilter) => void;
};

export default function GenreFilterPanel({ genreCounts, selected, onChange }: GenreFilterPanelProps) {
	const toggle = (name: string) => {
		onChange(selected.includes(name) ? selected.filter(g => g !== name) : [...selected, name]);
	};

	if (genreCounts.length === 0) return null;

	return (
		<FilterSection title="Genre" id={filterSectionId('genre')}>
			<div className={styles.grid}>
				{genreCounts.map(genre => (
					<FilterChip
						key={genre.name}
						label={genre.name}
						count={genre.count}
						selected={selected.includes(genre.name)}
						onClick={() => toggle(genre.name)}
					/>
				))}
			</div>
		</FilterSection>
	);
}
