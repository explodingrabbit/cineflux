'use client';

import { FunnelIcon } from '@phosphor-icons/react';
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
	// Opens the filter sheet — used by the empty-state CTA, which isn't tied
	// to any one facet.
	onEditAny: () => void;
};

export default function FilterControls({ facets, onEditAny }: FilterControlsProps) {
	const active = facets.filter(facet => facet.picks.length > 0);

	if (active.length === 0) {
		return (
			<button type="button" className={styles.pill} onClick={onEditAny}>
				<FunnelIcon size={16} weight="regular" aria-hidden="true" />
				What to watch?
			</button>
		);
	}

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
