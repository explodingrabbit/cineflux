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
		<Button size="sm" isActive={selected} onClick={onClick}>
			{label}
			<CountPill count={count} isActive={selected} />
		</Button>
	);
}
