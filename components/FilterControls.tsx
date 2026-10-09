'use client';

import FilterSummaryPill from './FilterSummaryPill';
import HorizontalScrollRow from './HorizontalScrollRow';
import styles from './FilterControls.module.css';

type FilterFacet = {
	key: string;
	label: string;
	picks: string[];
	join: (labels: string[]) => string;
	onEdit: () => void;
	onClear: () => void;
	// Passed straight through to this facet's own FilterSummaryPill.
	className?: string;
};

type FilterControlsProps = {
	facets: FilterFacet[];
};

export default function FilterControls({ facets }: FilterControlsProps) {
	const active = facets.filter(facet => facet.picks.length > 0);

	return (
		<HorizontalScrollRow className={styles.pillRow} smallArrows>
			{active.map(facet => (
				<FilterSummaryPill
					key={facet.key}
					label={facet.label}
					picks={facet.picks}
					join={facet.join}
					onEdit={facet.onEdit}
					onClear={facet.onClear}
					className={facet.className}
				/>
			))}
		</HorizontalScrollRow>
	);
}
