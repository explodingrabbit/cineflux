'use client';

import { useState } from 'react';
import type { ProviderFilter } from '@/lib/watchlist';
import ProviderChip from './ProviderChip';
import Switch from './Switch';
import styles from './ProviderFilterPanel.module.css';

type ProviderFilterPanelProps = {
	providerCounts: Array<{ id: number; name: string; logoPath: string | null; count: number }>;
	filter: ProviderFilter;
	onChange: (filter: ProviderFilter) => void;
};

// Keeps the sheet short by default, same convention (and threshold) as
// GenreFilterPanel.
const VISIBLE_COUNT = 8;

const helperText = (enabled: boolean, pickedCount: number): string => {
	const svc = pickedCount === 1 ? 'service' : 'services';
	if (!enabled) {
		return pickedCount > 0
			? `Off. Your ${pickedCount} picked ${svc} will be remembered.`
			: 'Off. Turn on to filter by the services you use.';
	}
	return pickedCount > 0
		? `Showing films available on ${pickedCount} selected ${svc}.`
		: 'Pick at least one service to start filtering.';
};

export default function ProviderFilterPanel({ providerCounts, filter, onChange }: ProviderFilterPanelProps) {
	// Same rationale as GenreFilterPanel's showAll default: a pick that would
	// otherwise be hidden behind "+N more" should never start invisible.
	const [showAll, setShowAll] = useState(() =>
		filter.ids.some(id => !providerCounts.slice(0, VISIBLE_COUNT).some(provider => provider.id === id))
	);
	const visible = showAll ? providerCounts : providerCounts.slice(0, VISIBLE_COUNT);
	const hiddenCount = providerCounts.length - VISIBLE_COUNT;

	const toggleProvider = (id: number) => {
		onChange({ ...filter, ids: filter.ids.includes(id) ? filter.ids.filter(pickedId => pickedId !== id) : [...filter.ids, id] });
	};

	if (providerCounts.length === 0) return null;

	return (
		<section className={styles.section}>
			<div className={styles.heading}>
				<h3 className={styles.headingText}>Filter by watch providers</h3>
				<Switch
					checked={filter.enabled}
					onChange={enabled => onChange({ ...filter, enabled })}
					label="Filter by watch providers"
				/>
			</div>
			<p className={styles.helper}>{helperText(filter.enabled, filter.ids.length)}</p>
			<div className={`${styles.grid} ${filter.enabled ? '' : styles.gridOff}`}>
				{visible.map(provider => (
					<ProviderChip
						key={provider.id}
						name={provider.name}
						logoPath={provider.logoPath}
						count={provider.count}
						selected={filter.ids.includes(provider.id)}
						disabled={!filter.enabled}
						onToggle={() => toggleProvider(provider.id)}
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
