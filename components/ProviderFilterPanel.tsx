'use client';

import type { ProviderCount, ProviderFilter, ProviderKind } from '@/lib/watchlist';
import { useRevealList } from '@/lib/hooks/useRevealList';
import FilterSection from './FilterSection';
import ProviderChip from './ProviderChip';
import RevealMoreButton from './RevealMoreButton';
import Switch from './Switch';
import styles from './ProviderFilterPanel.module.css';

type ProviderFilterPanelProps = {
	providerCounts: ProviderCount[];
	filter: ProviderFilter;
	onChange: (filter: ProviderFilter) => void;
};

// Keeps each group short by default, same convention (and threshold) as
// GenreFilterPanel.
const VISIBLE_COUNT = 8;

// Same three groups, order, and labels as FilmLinks' own where-to-watch
// sidebar on the film page.
const GROUPS: Array<{ kind: ProviderKind; label: string }> = [
	{ kind: 'free', label: 'Free' },
	{ kind: 'flatrate', label: 'Stream' },
	{ kind: 'rentBuy', label: 'Rent or Buy' },
];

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

type ProviderGroupProps = {
	label: string;
	providers: ProviderCount[];
	filter: ProviderFilter;
	onChange: (filter: ProviderFilter) => void;
};

// Its own "+N more" state per group — a group with only a couple of
// providers shouldn't be held hostage by another group's reveal, or vice
// versa.
function ProviderGroup({ label, providers, filter, onChange }: ProviderGroupProps) {
	const { visible, hiddenCount, reveal } = useRevealList(
		providers,
		provider => filter.ids.includes(provider.id),
		VISIBLE_COUNT
	);

	const toggleProvider = (id: number) => {
		onChange({ ...filter, ids: filter.ids.includes(id) ? filter.ids.filter(pickedId => pickedId !== id) : [...filter.ids, id] });
	};

	if (providers.length === 0) return null;

	return (
		<div className={styles.group}>
			<div className={styles.groupLabel}>{label}</div>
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
				<RevealMoreButton hiddenCount={hiddenCount} onClick={reveal} />
			</div>
		</div>
	);
}

export default function ProviderFilterPanel({ providerCounts, filter, onChange }: ProviderFilterPanelProps) {
	if (providerCounts.length === 0) return null;

	return (
		<FilterSection
			title="Filter by watch providers"
			headingExtra={
				<Switch
					checked={filter.enabled}
					onChange={enabled => onChange({ ...filter, enabled })}
					label="Filter by watch providers"
				/>
			}
		>
			<p className={styles.helper}>{helperText(filter.enabled, filter.ids.length)}</p>
			<div className={styles.groups}>
				{GROUPS.map(({ kind, label }) => (
					<ProviderGroup
						key={kind}
						label={label}
						providers={providerCounts.filter(provider => provider.kind === kind)}
						filter={filter}
						onChange={onChange}
					/>
				))}
			</div>
		</FilterSection>
	);
}
