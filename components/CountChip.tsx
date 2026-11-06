'use client';

import Button from './Button';
import CountPill from './CountPill';

type CountChipProps = {
	label: string;
	count: number;
	selected: boolean;
	onToggle: () => void;
};

export default function CountChip({ label, count, selected, onToggle }: CountChipProps) {
	return (
		<Button size="sm" isActive={selected} onClick={onToggle}>
			{label}
			<CountPill count={count} isActive={selected} />
		</Button>
	);
}
