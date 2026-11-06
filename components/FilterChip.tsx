'use client';

import Button from './Button';
import CountPill from './CountPill';

type FilterChipProps = {
	label: string;
	count: number;
	selected: boolean;
	onClick: () => void;
};

export default function FilterChip({ label, count, selected, onClick }: FilterChipProps) {
	return (
		// Named explicitly: computed from the content, the name can run the label
		// and count together ("Drama12") wherever the browser adds no space.
		<Button size="sm" isActive={selected} onClick={onClick} aria-label={`${label}, ${count}`}>
			{label}
			<CountPill count={count} isActive={selected} />
		</Button>
	);
}
